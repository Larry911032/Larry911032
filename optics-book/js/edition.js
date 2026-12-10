// 版本設定：打包時由 tools/build.mjs 用 define 換掉 __EDITION__。
// 'trial' = 公開網站上的試讀版，'full' = 付費完整版。
// 目前光學立體書還沒拆試讀版，公開網站直接是完整版。
// 直接用 dev.html 開原始碼時沒有 __EDITION__，就當成完整版。
/* global __EDITION__ */
export const EDITION = typeof __EDITION__ !== 'undefined' ? __EDITION__ : 'full';
export const IS_TRIAL = EDITION === 'trial';

// 試讀版「取得完整版」按鈕要連到的地方（Portaly 商品頁建好後，換成商品的網址）
// 光學立體書的商品頁還沒建立，先連到賣場首頁
export const BUY_URL = 'https://portaly.cc/aijobkit';
