// Quyết định đồng bộ bản lưu giữa máy này và cloud, so sánh theo dấu thời gian savedAt.
// localSavedAt / cloudSavedAt: null khi phía đó chưa có bản lưu.
// syncedAt: savedAt của bản đã khớp hai bên ở lần đồng bộ gần nhất trên máy này, null nếu chưa từng.
export function chooseSyncAction(localSavedAt, cloudSavedAt, syncedAt) {
  if (cloudSavedAt === null) return localSavedAt === null ? 'none' : 'upload';
  if (localSavedAt === null) return 'download';
  if (localSavedAt === cloudSavedAt) return 'none';
  const isLocalChanged = localSavedAt !== syncedAt;
  const isCloudChanged = cloudSavedAt !== syncedAt;
  if (isLocalChanged && !isCloudChanged) return 'upload';
  if (!isLocalChanged && isCloudChanged) return 'download';
  // Cả hai phía đều đổi kể từ lần đồng bộ trước: để người chơi chọn, không tự ghi đè.
  return 'ask';
}
