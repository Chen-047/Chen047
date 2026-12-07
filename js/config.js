// 資料儲存後端設定
// - 'local'   ：存在瀏覽器 localStorage（M1 雛型用，不需任何帳號）
// - 'supabase'：M2 串接雲端資料庫（填入下方 URL 與 publishable/anon key）
export const CONFIG = {
  backend: 'local',
  supabase: {
    url: '',      // 例如 https://xxxx.supabase.co
    anonKey: '',  // publishable (anon) key，可公開放在前端；權限由 RLS 控制
  },
};
