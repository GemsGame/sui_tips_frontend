import {
  ConnectButton,
  useCurrentAccount,
  useSuiClient,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { useEffect, useState } from "react";

interface TipJar {
  objectId: string;
  owner: string;
  total: number;
}

const ID = "0x68124430fa953bdb50436c73787c5dcb4ac0823c714c91227cdc2d6ece2e7946";

function App() {
  const suiClient = useSuiClient();
  const account = useCurrentAccount();
  const [tipJars, setTipJars] = useState<TipJar[]>([]);

  const {
    mutate: signAndExecute
  } = useSignAndExecuteTransaction();

  function create() {
    const tx = new Transaction();

    if (!account) {
      return null;
    }

    tx.moveCall({
      arguments: [tx.pure.address(account.address)],
      target: `${ID}::sui_tips::create_tip_jar`,
    });

    signAndExecute(
      {
        transaction: tx,
      },
      {
        onSuccess: async ({ digest }) => {
          try {
            const result = await suiClient.waitForTransaction({
              digest: digest,
              options: {
                showEffects: true,
                showObjectChanges: true, // Добавляем для получения objectChanges
              },
            });

            // Ищем созданный TipJar в objectChanges
            const createdTipJar = result.objectChanges?.find(
              (change: any) =>
                change.type === "created" &&
                change.objectType?.includes("sui_tips::TipJar")
            );

            if (createdTipJar) {
              console.log("Created TipJar ID:", createdTipJar);
              // Можно сохранить ID в состоянии или сделать что-то еще
            } else {
              console.log("TipJar created but object not found in changes");
              console.log("All object changes:", result.objectChanges);
            }
          } catch (error) {
            console.error("Error waiting for transaction:", error);
          }
        },
        onError: (error) => {
          console.error("Transaction failed:", error);
        },
      }
    );
  }

  useEffect(() => {
    fetchAllTipJars();
  }, []);

  const fetchAllTipJars = async () => {
    try {
      // Ищем все транзакции где создавались TipJar
      const transactions = await suiClient.queryTransactionBlocks({
        filter: {
          MoveFunction: {
            package:ID,
            module: "sui_tips",
            function: "create_tip_jar",
          },
        },
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
        limit: 100, // ограничиваем количество
      });

      const jarIds: string[] = [];

      // Собираем ID всех созданных TipJar
      transactions.data.forEach((tx) => {
        tx.objectChanges?.forEach((change) => {
          if (
            change.type === "created" &&
            "objectType" in change &&
            change.objectType.includes("TipJar")
          ) {
            jarIds.push(change.objectId);
          }
        });
      });

      // Получаем данные объектов
      if (jarIds.length > 0) {
        const objects = await suiClient.multiGetObjects({
          ids: jarIds,
          options: {
            showContent: true,
            showOwner: true,
          },
        });

        const allJars = objects
          .filter((obj) => obj.data?.content && obj.data.objectId)
          .map((obj) => {
            const content = obj.data!.content as any;
            return {
              objectId: obj.data!.objectId,
              owner: content.fields.owner,
              total: parseInt(content.fields.total || 0),
              currentOwner: (obj.data!.owner as any)?.AddressOwner,
            };
          });

        setTipJars(allJars);
      }
    } catch (error) {
      console.error("Error fetching all TipJars:", error);
    }
  };


  const sendTip = async (tipJarId: string) => {
    if (!account) {
      alert('Please connect your wallet');
      return;
    }

    const tx = new Transaction();

    // 1. Разбиваем монету на нужную сумму
    const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(1)]);

    // 2. Вызываем функцию tip
    tx.moveCall({
      target: `${ID}::sui_tips::tip`,
      arguments: [
        tx.object(tipJarId), // jar: &mut TipJar
        coin,                // coin: Coin<SUI>
      ],
    });

    signAndExecute(
      {
        transaction: tx,
      },
      {
        onSuccess: (result) => {
          console.log('Tip sent successfully:', result);
          alert(`Successfully sent ${1 / 1_000_000_000} SUI tip!`);
        },
        onError: (error) => {
          console.error('Failed to send tip:', error);
          alert('Failed to send tip');
        },
      }
    );
  };

  return (
    <div className="flex flex-wrap">
      <div className="w-full flex justify-end p-8 gap-8">
        <ConnectButton />
        <button
          className="bg-blue-500 rounded-md p-2 text-white text-sm cursor-pointer active:bg-blue-300 font-bold"
          onClick={() => create()}
        >
          Create a Jar
        </button>
      </div>

      <div className="flex flex-wrap w-full p-8">
        <div className="flex w-full justify-center ">
          <div className="justify-center flex-col text-center max-w-lg">
            <h1 className="text-5xl font-bold text-blue-400">Tip Jars</h1>
            <div className="text-blue-400 text-center mt-2">
              These are tip jars, the user can create his own jar in which SUI
              coins can be accepted.
            </div>
            <div></div>
          </div>
        </div>

        <div className="flex w-full rounded-t-xl bg-gray-100 p-4 text-sm font-semibold text-gray-700 dark:bg-slate-700 dark:text-white mt-8">
          <div className="flex-1 text-left">ID</div>
          <div className="flex-1 text-left">Owner</div>
          <div className="flex-1 text-left">Total</div>
          <div className="flex-1 text-left">Action</div>
        </div>

    
          {tipJars.map((item) => {
            return (
              <div key={item.objectId} className="flex w-full rounded-xl p-4 ">
                <div className="flex-1 text-left">{item.objectId.slice(0, 5) + "..." + item.objectId.slice(-5)}</div>
                <div className="flex-1 text-left">{item.owner.slice(0, 5) + "..." + item.owner.slice(-5)}</div>
                <div className="flex-1 text-left">{(item.total / 1_000_000_000).toFixed(9)}</div>
                <div className="flex-1 text-left">
                  <button className="bg-blue-500 rounded-md p-2 text-white text-sm cursor-pointer active:bg-blue-300 font-bold" onClick={() => sendTip(item.objectId)}>
                    Send tips
                  </button>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}

export default App;
