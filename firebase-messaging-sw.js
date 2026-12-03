
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDJ3hBgA-pocUyPM7iBLG0EqNPtfyX-KSQ",
  authDomain: "together-fund-b6b98.firebaseapp.com",
  projectId: "together-fund-b6b98",
  storageBucket: "together-fund-b6b98.firebasestorage.app",
  messagingSenderId: "889992097094",
  appId: "1:889992097094:web:8ff2ca7b34a4b0d9394947"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "TOGETHER FUND";

  const options = {
    body: payload.notification?.body ||
      "Your monthly contribution reminder.",
    icon: "https://sahadevdas093-cell.github.io/together-fund/icon-512.png",
    data: {
      url: "https://sahadevdas093-cell.github.io/together-fund/"
    }
  };

  self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    clients.openWindow(
      "https://sahadevdas093-cell.github.io/together-fund/"
    )
  );
});
