// An iPhone keeps the address you were on, code included, when the app's details name no start page. Other phones need one.
document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'apple.webmanifest' : 'app.webmanifest' }));
