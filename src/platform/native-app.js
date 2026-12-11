// Bản cài trên Android (Capacitor, xem capacitor.config.json): mọi file game đã nằm sẵn trong APK.
// Capacitor tự gắn window.Capacitor vào trang trước khi game chạy; bản web không nạp Capacitor nên không có.
export const isNativeApp = Boolean(window.Capacitor);
