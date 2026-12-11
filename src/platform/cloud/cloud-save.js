// Lưu tiến độ lên cloud: đăng nhập Google (Firebase Auth), mỗi tài khoản một bản lưu trong Firestore (saves/{uid}).
// Chỉ nạp Firebase từ CDN khi bản build có cấu hình. Nhờ vậy game không thêm dependency và vẫn chạy như cũ khi chưa cấu hình.
import { registerPlugin } from '@capacitor/core';
import { chooseSyncAction } from './sync-decision.js';
import { isNativeApp } from '../native-app.js';

(function () {
  const FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/13.5.0';
  const SYNCED_KEY = 'pg-cloud-synced';
  const env = import.meta.env;
  const firebaseConfig = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  // App Android đăng nhập bằng hộp chọn tài khoản của Android (android/.../GoogleSignInPlugin.java), cần Web client ID của dự án Firebase.
  const googleWebClientId = env.VITE_GOOGLE_WEB_CLIENT_ID;
  const GoogleSignIn = registerPlugin('GoogleSignIn');
  const SIGN_IN_CANCELED = 'CANCELED';   // phải trùng CANCELED_CODE trong GoogleSignInPlugin.java

  // Máy khác đã ghi lên cloud sau lần đồng bộ gần nhất của máy này.
  class SyncConflictError extends Error {
    constructor() {
      super(PG.t('The cloud save was changed on another device.'));
      this.name = 'SyncConflictError';
    }
  }

  let firebase = null;        // { auth, db, authApi, firestoreApi } sau khi nạp xong SDK
  let pendingJson = null;     // bản lưu mới nhất đang chờ đẩy lên
  let isUploading = false;
  let hasReportedUploadError = false;

  const CloudSave = {
    // App Android thiếu Web client ID thì không đăng nhập được: ẩn nút đăng nhập (kéo theo ẩn Trade).
    isConfigured: Object.values(firebaseConfig).every(Boolean) && (!isNativeApp || Boolean(googleWebClientId)),
    isReady: false,           // SDK đã nạp và đã biết trạng thái đăng nhập: lúc này mới hiện nút đăng nhập
    user: null,               // { uid, name } khi đã đăng nhập
    isSynced: false,          // đã đối chiếu xong với cloud: từ đây mỗi lần lưu đều được đẩy lên
    SyncConflictError,

    // onUserChanged(): gọi mỗi lần đăng nhập/đăng xuất, kể cả lần khôi phục phiên khi mở game.
    // onUploadError(error): đẩy bản lưu lên thất bại.
    async start({ onUserChanged, onUploadError }) {
      if (!this.isConfigured) return;
      this.onUploadError = onUploadError;
      const [appApi, authApi, firestoreApi] = await Promise.all([
        import(/* @vite-ignore */ `${FIREBASE_CDN}/firebase-app.js`),
        import(/* @vite-ignore */ `${FIREBASE_CDN}/firebase-auth.js`),
        import(/* @vite-ignore */ `${FIREBASE_CDN}/firebase-firestore-lite.js`),
      ]);
      const app = appApi.initializeApp(firebaseConfig);
      firebase = { auth: authApi.getAuth(app), db: firestoreApi.getFirestore(app), authApi, firestoreApi };
      authApi.onAuthStateChanged(firebase.auth, (user) => {
        this.user = user ? { uid: user.uid, name: user.displayName || user.email || PG.t('Google account') } : null;
        this.isSynced = false;
        pendingJson = null;
        this.isReady = true;
        onUserChanged();
      });
    },

    // Web: phải gọi ngay trong sự kiện bấm nút, nếu không trình duyệt sẽ chặn cửa sổ đăng nhập.
    // App Android: Google chặn cửa sổ đó trong WebView, nên lấy ID token từ hộp chọn tài khoản của Android rồi đăng nhập Firebase bằng token.
    async signIn() {
      const { authApi, auth } = firebase;
      if (!isNativeApp) return authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider());
      let idToken;
      try {
        ({ idToken } = await GoogleSignIn.signIn({ webClientId: googleWebClientId }));
      } catch (error) {
        if (error.code === SIGN_IN_CANCELED) return null;   // người chơi tự đóng hộp chọn tài khoản
        throw error;
      }
      return authApi.signInWithCredential(auth, authApi.GoogleAuthProvider.credential(idToken));
    },

    signOut() {
      return firebase.authApi.signOut(firebase.auth);
    },

    // Đối chiếu bản lưu trên máy (chuỗi JSON, hoặc null nếu chưa có) với bản trên cloud. Nếu chỉ máy này thay đổi thì tự đẩy lên.
    // Trả về { action, cloudJson }. Nơi gọi tự xử lý 'download' và 'ask', vì hai trường hợp này cần tải lại game hoặc hỏi người chơi.
    async reconcile(localJson) {
      const snapshot = await firebase.firestoreApi.getDoc(saveRef());
      const cloudSave = snapshot.exists() ? snapshot.data() : null;
      const localSavedAt = localJson === null ? null : savedAtOf(localJson);
      const action = chooseSyncAction(localSavedAt, cloudSave ? cloudSave.savedAt : null, readSyncedAt());
      if (action === 'upload') await writeSave(localJson, false);
      if (action === 'none' && localSavedAt !== null) writeSyncedAt(localSavedAt);
      if (action === 'upload' || action === 'none') this.isSynced = true;
      return { action, cloudJson: cloudSave ? cloudSave.data : null };
    },

    // Người chơi chọn giữ bản trên máy: ghi đè bản trên cloud.
    async overwriteCloud(localJson) {
      await writeSave(localJson, true);
      this.isSynced = true;
    },

    // Gọi sau mỗi lần lưu trên máy. Nhiều lần lưu dồn lại thì chỉ đẩy bản mới nhất, mỗi lần một bản.
    queueUpload(json) {
      if (!this.user || !this.isSynced) return;
      pendingJson = json;
      if (!isUploading) flushUploads();
    },

    async deleteSave() {
      await firebase.firestoreApi.deleteDoc(saveRef());
      writeSyncedAt(null);
    },

    // Kết nối Firestore cho tính năng online khác (trao đổi Pokémon). Chỉ gọi khi đã đăng nhập.
    firestore() {
      return { db: firebase.db, api: firebase.firestoreApi };
    },

    // ID token để máy chủ đấu xếp hạng (worker/matchmaker.js) biết đây là tài khoản nào. Hết hạn thì Firebase tự lấy mới.
    getIdToken() {
      return firebase.auth.currentUser.getIdToken();
    },
  };

  function saveRef() {
    return firebase.firestoreApi.doc(firebase.db, 'saves', CloudSave.user.uid);
  }

  // Bản lưu cũ chưa có savedAt được tính là 0.
  function savedAtOf(json) {
    return JSON.parse(json).savedAt ?? 0;
  }

  function readSyncedAt() {
    try {
      const marker = JSON.parse(localStorage.getItem(SYNCED_KEY) || 'null');
      return marker && marker.uid === CloudSave.user.uid ? marker.savedAt : null;
    } catch (error) {
      console.warn('Cloud sync marker unreadable: treating this device as never synced.', error);
      return null;
    }
  }

  function writeSyncedAt(savedAt) {
    try {
      localStorage.setItem(SYNCED_KEY, JSON.stringify({ uid: CloudSave.user.uid, savedAt }));
    } catch (error) {
      console.warn('Cloud sync marker not stored: the next sync will ask which save to keep.', error);
    }
  }

  // Ghi trong transaction. Nếu máy khác đã ghi lên cloud thì dừng lại để không đè mất tiến độ của máy đó,
  // trừ khi người chơi đã tự chọn ghi đè (isForced).
  async function writeSave(json, isForced) {
    const { firestoreApi, db } = firebase;
    const ref = saveRef(), savedAt = savedAtOf(json), syncedAt = readSyncedAt();
    await firestoreApi.runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      const cloudSavedAt = snapshot.exists() ? snapshot.data().savedAt : null;
      if (!isForced && cloudSavedAt !== null && cloudSavedAt !== syncedAt) throw new SyncConflictError();
      transaction.set(ref, { data: json, savedAt });
    });
    writeSyncedAt(savedAt);
  }

  async function flushUploads() {
    isUploading = true;
    while (pendingJson !== null && CloudSave.user && CloudSave.isSynced) {
      const json = pendingJson;
      pendingJson = null;
      try {
        await writeSave(json, false);
        hasReportedUploadError = false;
      } catch (error) {
        const isConflict = error instanceof SyncConflictError;
        // Bị xung đột thì ngừng đẩy lên, chờ người chơi chọn bản ở màn tiêu đề.
        if (isConflict) CloudSave.isSynced = false;
        // Lỗi mạng thì lần lưu sau sẽ thử lại, và chỉ báo một lần cho tới khi đẩy lên được.
        if (isConflict || !hasReportedUploadError) CloudSave.onUploadError(error);
        if (!isConflict) hasReportedUploadError = true;
      }
    }
    isUploading = false;
  }

  PG.CloudSave = CloudSave;
})();
