importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyDVIGDACah3qrOYtcrMqo61RYdaAtQLkqc",
  authDomain: "martusqt.firebaseapp.com",
  projectId: "martusqt",
  storageBucket: "martusqt.firebasestorage.app",
  messagingSenderId: "1051950505063",
  appId: "1:1051950505063:web:66fe04cab41030961bc8c2",
  measurementId: "G-3C38HXYHEQ"
});

const messaging = firebase.messaging();

// 알림 클릭 시 앱 열기
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/');
    })
  );
});
