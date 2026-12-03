
const admin = require("firebase-admin");

const serviceAccount = JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const messaging = admin.messaging();

async function sendMonthlyReminders() {
  // Check India date: reminder sirf 7th ko bhejna hai
  const indiaDate = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata"
  });

  if (indiaDate.slice(8, 10) !== "07") {
    console.log("Today is not the 7th in India. No reminder sent.");
    return;
  }

  const monthId = indiaDate.slice(0, 7);

  // Prevent duplicate monthly reminders
  const logRef = db.collection("reminderLogs").doc(monthId);
  const logSnap = await logRef.get();

  if (logSnap.exists) {
    console.log("Monthly reminder already sent.");
    return;
  }

  const usersSnap = await db.collection("users").get();

  const eligibleUsers = new Set(
    usersSnap.docs
      .filter(doc => ["member", "admin"].includes(doc.data().role))
      .map(doc => doc.id)
  );

  const tokensSnap = await db.collection("fcmTokens").get();

  const tokenDocs = tokensSnap.docs.filter(doc => {
    const data = doc.data();
    return eligibleUsers.has(data.uid) && data.token;
  });

  if (tokenDocs.length === 0) {
    console.log("No registered devices found.");
    return;
  }

  let successCount = 0;

  // FCM allows up to 500 tokens per batch
  for (let i = 0; i < tokenDocs.length; i += 500) {
    const batch = tokenDocs.slice(i, i + 500);

    const response = await messaging.sendEachForMulticast({
      tokens: batch.map(doc => doc.data().token),

      notification: {
        title: "TOGETHER FUND - Payment Reminder",
        body: "Dear Member, your monthly contribution of ₹2,000 is due on the 10th. Please make your payment on time."
      },

      webpush: {
        notification: {
          icon: "https://sahadevdas093-cell.github.io/together-fund/icon-512.png"
        },
        fcmOptions: {
          link: "https://sahadevdas093-cell.github.io/together-fund/"
        }
      }
    });

    successCount += response.successCount;

    // Remove invalid device tokens
    for (let j = 0; j < response.responses.length; j++) {
      if (!response.responses[j].success) {
        const code = response.responses[j].error?.code || "";

        if (
          code.includes("registration-token-not-registered") ||
          code.includes("invalid-registration-token")
        ) {
          await batch[j].ref.delete();
        }
      }
    }
  }

  await logRef.set({
    month: monthId,
    sentAt: admin.firestore.FieldValue.serverTimestamp(),
    successfulDevices: successCount
  });

  console.log("Reminder process completed. Successful devices:", successCount);
}

sendMonthlyReminders().catch(error => {
  console.error("Reminder failed:", error);
  process.exit(1);
});
