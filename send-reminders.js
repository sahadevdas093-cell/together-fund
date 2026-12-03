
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
  const testMode = process.env.TEST_MODE === "true";

  const indiaDate = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata"
  });

  // Normal reminder sirf 7th ko bhejna hai
  if (!testMode && indiaDate.slice(8, 10) !== "07") {
    console.log("Today is not the 7th in India. No reminder sent.");
    return;
  }

  const monthId = indiaDate.slice(0, 7);

  // Test mode monthly log ko check ya update nahi karega
  const logRef = db.collection("reminderLogs").doc(monthId);

  if (!testMode) {
    const logSnap = await logRef.get();

    if (logSnap.exists) {
      console.log("Monthly reminder already sent.");
      return;
    }
  }

  // Users ke roles check karo
  const usersSnap = await db.collection("users").get();

  const eligibleUsers = new Set(
    usersSnap.docs
      .filter(doc => {
        const role = String(doc.data().role || "").toLowerCase();

        if (testMode) {
          return role === "admin";
        }

        return role === "admin" || role === "member";
      })
      .map(doc => doc.id)
  );

  // Registered device tokens
  const tokensSnap = await db.collection("fcmTokens").get();

  const tokenDocs = tokensSnap.docs.filter(doc => {
    const data = doc.data();
    return eligibleUsers.has(data.uid) && data.token;
  });

  if (tokenDocs.length === 0) {
    console.log("No eligible registered devices found.");
    return;
  }

  let successCount = 0;
  let failureCount = 0;

  for (let i = 0; i < tokenDocs.length; i += 500) {
    const batch = tokenDocs.slice(i, i + 500);

    const response = await messaging.sendEachForMulticast({
      tokens: batch.map(doc => doc.data().token),

      notification: {
        title: testMode
          ? "TOGETHER FUND - Test Notification"
          : "TOGETHER FUND - Payment Reminder",

        body: testMode
          ? "Success! Your TOGETHER FUND notification system is working."
          : "Dear Member, your monthly contribution of ₹2,000 is due on the 10th. Please make your payment on time."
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
    failureCount += response.failureCount;

    // Invalid device tokens remove karo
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

  // Test mode monthly log save nahi karega
  if (!testMode) {
    await logRef.set({
      month: monthId,
      sentAt: admin.firestore.FieldValue.serverTimestamp(),
      successfulDevices: successCount
    });
  }

  console.log(
    testMode ? "TEST completed." : "Monthly reminder completed.",
    "Successful:", successCount,
    "Failed:", failureCount
  );
}

sendMonthlyReminders().catch(error => {
  console.error("Reminder failed:", error);
  process.exit(1);
});
