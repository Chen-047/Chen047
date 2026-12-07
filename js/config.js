// 資料儲存後端設定
// - 'local'   ：存在瀏覽器 localStorage（M1 雛型用，不需任何帳號）
// - 'supabase'：M2 串接雲端資料庫（填入下方 URL 與 publishable/anon key）
export const CONFIG = {
  backend: 'supabase',
  supabase: {
    url: 'https://blgypxnckbmntepojtxc.supabase.co',
    anonKey: 'sb_publishable_bflcqJhaWGW7_nb0vQ0cmA_KEjyFxJU', // publishable key，本來就是設計給前端公開用的；權限由 RLS 控制
  },
};
