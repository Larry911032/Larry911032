// 試讀版的課程清單：第 1、2 課完整收錄，第 3～7 課只留封面資訊（標題、大概念、學習目標），
// 課文、立體圖、挑戰和測驗都不會被打包進試讀版。
import l1 from './l1-charge.js';
import l2 from './l2-current.js';

const stub = (o) => ({ ...o, locked: true });

export const LESSONS = [
  l1,
  l2,
  stub({
    num: 3, slug: 'voltage', title: '電壓', en: 'Potential difference',
    short: '電池到底給了電荷什麼？用伏特計量量看電路裡的「高低差」。',
    bigIdea: '電壓是推動電荷的原因。電池讓每 1 庫侖的電荷帶著能量出發，燈泡把這些能量轉換成光和熱。',
    goals: ['知道電壓是每庫侖電荷轉換的能量：V = E ÷ Q', '用伏特計測量電壓，知道伏特計要並聯', '知道串聯時，各元件的電壓加起來等於電池的電壓'],
    figTitle: '用伏特計量兩個燈泡：在任何一條導線上點一下放探棒，搭配電位高度圖',
  }),
  stub({
    num: 4, slug: 'resistance', title: '電阻', en: 'Resistance',
    short: '拉動可變電阻，燈泡忽明忽暗。認識歐姆定律 V = I × R。',
    bigIdea: '電阻會阻礙電流。電壓固定時，電阻越大，電流越小。對溫度固定的金屬導體來說，電壓和電流成正比：<strong>V = I × R</strong>。',
    goals: ['知道電阻的意思：R = V ÷ I，單位歐姆 Ω', '用歐姆定律 V = I × R 計算', '認識可變電阻，以及不同元件的 I–V 圖'],
    figTitle: '可變電阻控制燈泡亮度：拖曳滑線變阻器，看兩個安培計一起變化',
  }),
  stub({
    num: 5, slug: 'circuits', title: '串聯與並聯', en: 'Series and parallel circuits',
    short: '同樣兩個燈泡，換個接法亮度就不同。家裡的電器為什麼都並聯？',
    bigIdea: '串聯只有一條路：電流處處相同，電壓被分掉。並聯有好幾條路：每條路的電壓相同，電流分開走，再匯合起來。',
    goals: ['比較串聯和並聯中電流、電壓、總電阻的規則', '解釋並聯時拿掉一個燈泡，其他燈泡為什麼還會亮', '知道家裡的電器都是並聯'],
    figTitle: '兩個燈泡，兩種接法：一鍵切換串聯和並聯，點燈泡可以拿掉',
  }),
  stub({
    num: 6, slug: 'power', title: '電功率與電費', en: 'Power and energy',
    short: '熱水壺和 LED 燈哪個比較耗電？學會看「瓦特」和「度」。',
    bigIdea: '電功率是每秒轉換多少電能：<strong>P = I × V</strong>。用了多少電，要看功率乘上使用的時間：<strong>E = P × t</strong>。電費就是用「度」來算的。',
    goals: ['用 P = I × V 計算電功率，認識瓦特', '用 E = P × t 計算電能，換算焦耳和「度」', '估算電費，知道同時用太多電器為什麼會跳電'],
    figTitle: '電錶、無熔絲開關和六種家電：插太多電器，超過 20 A 就跳電',
  }),
  stub({
    num: 7, slug: 'mains', title: '家庭用電與安全', en: 'Mains electricity and safety',
    short: '插座裡的三條線各有什麼任務？為什麼金屬外殼的電器要接地？',
    bigIdea: '家裡的電是 110 V 的交流電。<strong>火線</strong>送電、<strong>中性線</strong>讓電流回去、<strong>地線</strong>在故障時保護你。',
    goals: ['分辨直流電和交流電，知道台灣家用電是 110 V、60 Hz', '說出火線、中性線、地線的功能', '解釋接地、無熔絲開關、漏電斷路器怎麼保護人'],
    figTitle: '熱水壺漏電了，誰來保護你？火線、中性線、地線和漏電斷路器',
  }),
];
