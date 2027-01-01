/**
 * WriteMyFont Studio — Charset & Glyph Metadata Manager (charsets.js)
 * Built directly on top of But Ko's original cglyphlist.js (glyphMap / glyphList)
 * plus compact preset sets for Traditional Chinese, Simplified Chinese, English,
 * Digits, Punctuation, Japanese, and Custom Characters.
 */

export const SIMPLIFIED_COMMON_CHARS =
  '的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军很情者最立代想已通并提直题党程展五果料象员革位入常文总次品式活设及管特件长求老头基资边流路级少图山统接知较将组见计别她手角期根论运农指几九区强放决西被干做必战先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联什认六共权收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达走积示议声报斗完类八离华名确才科张信马节话米整空元况今集温传土许步群广石记需段研界拉林律叫且究观越织装影算低持音众书布复容儿须际商非验连断深难近矿千周委素技备半办青省列习响约支般史感劳便团往酸历市克何除消构府称太准精值号率族维划选标写存候毛亲快效斯院查江型眼王按格养易置派层片始却专状育厂京识适属圆包火住调满县局照参红细引听该铁价严';

export const CHARSET_PRESETS = [
  {
    id: 'english',
    label: '英文字母',
    desc: 'A–Z、a–z 共 52 字',
    badge: '52',
    group: '基礎',
  },
  {
    id: 'digits',
    label: '數字',
    desc: '0–9（輸出時自動產生全形數字）',
    badge: '10',
    group: '基礎',
  },
  {
    id: 'punctuation',
    label: '標點符號',
    desc: '常用半形與全形標點符號',
    badge: '48',
    group: '基礎',
  },
  {
    id: 'zht_basic',
    label: '中文繁體・基礎字',
    desc: '原版 WriteMyFont 基礎字（含注音、常用漢字）',
    badge: '185',
    group: '繁體中文',
  },
  {
    id: 'zht_pack1',
    label: '中文繁體・基本包 #1',
    desc: '高頻漢字第 1 組（原版 jf7000 當務字集順序）',
    badge: '400',
    group: '繁體中文',
  },
  {
    id: 'zht_pack2',
    label: '中文繁體・基本包 #2',
    desc: '高頻漢字第 2 組',
    badge: '400',
    group: '繁體中文',
  },
  {
    id: 'zht_pack3',
    label: '中文繁體・基本包 #3',
    desc: '高頻漢字第 3 組',
    badge: '400',
    group: '繁體中文',
  },
  {
    id: 'zht_sym',
    label: '中文繁體・完整符號',
    desc: '原版 WriteMyFont 基本包符號（含直排與注音）',
    badge: '318',
    group: '繁體中文',
  },
  {
    id: 'zhs_common',
    label: '中文簡體・常用字',
    desc: '現代漢語最常用 500 簡體漢字',
    badge: '500',
    group: '簡體中文',
  },
  {
    id: 'jp_kana',
    label: '日文・平假名 / 片假名',
    desc: '清音、濁音、促音與常用日文符號',
    badge: '180+',
    group: '日文',
  },
  {
    id: 'jp_kanji1',
    label: '日文・常用漢字精選',
    desc: '原版日文包漢字第 1 組',
    badge: '400',
    group: '日文',
  },
];

const ASCII_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const ASCII_LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const PUNCT_BASE = [
  'exclam', 'quotedbl', 'numbersign', 'dollar', 'percent', 'ampersand', 'quotesingle',
  'parenleft', 'parenright', 'asterisk', 'plus', 'comma', 'hyphen', 'period', 'slash',
  'colon', 'semicolon', 'less', 'equal', 'greater', 'question', 'at',
  'bracketleft', 'backslash', 'bracketright', 'underscore', 'asciitilde',
  'uni3001', 'uni3002', 'uni300C', 'uni300D', 'uni300E', 'uni300F',
  'uniFF01', 'uniFF08', 'uniFF09', 'uniFF0C', 'uniFF0E', 'uniFF1A', 'uniFF1B', 'uniFF1F',
  'uni300A', 'uni300B', 'uni3010', 'uni3011', 'emdash', 'ellipsis', 'uniFF5E',
];

function getGlobalGlyphMap() {
  return window.glyphMap || {};
}

function getGlobalGlyphList() {
  return window.glyphList || {};
}

/**
 * Generate a canonical glyph name from a single Unicode character
 */
export function charToGlyphName(char) {
  const cp = char.codePointAt(0);
  if (!cp) return null;
  // Check existing original glyphMap first so we preserve fullwidth/vert/ligature metadata
  const gmap = getGlobalGlyphMap();
  for (const key in gmap) {
    if (gmap[key] && gmap[key].c === char && key.indexOf('.vert') < 0) {
      return key;
    }
  }
  const hex = cp.toString(16).toUpperCase();
  return hex.length <= 4 ? `uni${hex.padStart(4, '0')}` : `u${hex}`;
}

/**
 * Ensure metadata exists for any glyph name (including custom unicode characters)
 */
export function getGlyphMeta(glyphName) {
  const gmap = getGlobalGlyphMap();
  if (gmap[glyphName]) return gmap[glyphName];

  const m4 = /^uni([0-9A-F]{4})$/i.exec(glyphName);
  if (m4) {
    const cp = parseInt(m4[1], 16);
    return { c: String.fromCodePoint(cp), w: cp < 128 ? 'P' : 'F', n: `U+${m4[1].toUpperCase()}` };
  }
  const m5 = /^u([0-9A-F]{4,6})$/i.exec(glyphName);
  if (m5) {
    const cp = parseInt(m5[1], 16);
    return { c: String.fromCodePoint(cp), w: cp < 128 ? 'P' : 'F', n: `U+${m5[1].toUpperCase()}` };
  }
  if (glyphName && glyphName.length === 1) {
    return { c: glyphName, w: 'P', n: '基本拉丁字元' };
  }
  return { c: glyphName || '?', w: 'F', n: '' };
}

/**
 * Build unicode codepoint for a glyph name
 */
export function getGlyphUnicode(glyphName) {
  if (!glyphName) return null;
  if (/\.vert$/i.test(glyphName)) return null;
  const m4 = /^uni([0-9A-F]{4})$/i.exec(glyphName);
  if (m4) return parseInt(m4[1], 16);
  const m5 = /^u([0-9A-F]{4,6})$/i.exec(glyphName);
  if (m5) return parseInt(m5[1], 16);
  const meta = getGlyphMeta(glyphName);
  if (meta && meta.c && Array.from(meta.c).length === 1) {
    return meta.c.codePointAt(0);
  }
  return null;
}

/**
 * Format unicode codepoint nicely as U+XXXX
 */
export function formatUnicode(glyphName) {
  const cp = getGlyphUnicode(glyphName);
  if (cp === null) return glyphName;
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Convert raw custom text into deduplicated glyph names
 */
export function parseCustomChars(text) {
  if (!text) return [];
  const seen = new Set();
  const out = [];
  for (const ch of Array.from(text)) {
    if (ch === '\n' || ch === '\r' || ch === '\t' || ch === ' ') continue;
    const gn = charToGlyphName(ch);
    if (gn && !seen.has(gn)) {
      seen.add(gn);
      out.push(gn);
    }
  }
  return out;
}

/**
 * Build ordered, deduplicated glyph list for a project based on selected presets + custom text
 */
export function buildProjectGlyphList(presetIds = [], customText = '') {
  const glist = getGlobalGlyphList();
  const gmap = getGlobalGlyphMap();
  const seen = new Set();
  const result = [];

  const push = (gn) => {
    if (!gn || seen.has(gn)) return;
    seen.add(gn);
    result.push(gn);
  };

  for (const id of presetIds) {
    switch (id) {
      case 'english':
        ASCII_UPPER.forEach(push);
        ASCII_LOWER.forEach(push);
        break;
      case 'digits':
        DIGITS.forEach(push);
        break;
      case 'punctuation':
        PUNCT_BASE.forEach((gn) => { if (gmap[gn] || gn.startsWith('uni')) push(gn); });
        break;
      case 'zht_basic':
        (glist['基礎字'] || []).forEach(push);
        break;
      case 'zht_pack1':
        (glist['基本包-漢字#1'] || []).forEach(push);
        break;
      case 'zht_pack2':
        (glist['基本包-漢字#2'] || []).forEach(push);
        break;
      case 'zht_pack3':
        (glist['基本包-漢字#3'] || []).forEach(push);
        break;
      case 'zht_sym':
        (glist['基本包-符號'] || []).forEach(push);
        break;
      case 'zhs_common':
        for (const ch of Array.from(SIMPLIFIED_COMMON_CHARS)) {
          push(charToGlyphName(ch));
        }
        break;
      case 'jp_kana': {
        const jsym = glist['日文包-符號'] || [];
        if (jsym.length) {
          jsym.forEach(push);
        } else {
          // Fallback: Hiragana & Katakana Unicode blocks
          for (let cp = 0x3041; cp <= 0x3093; cp++) push(`uni${cp.toString(16).toUpperCase()}`);
          for (let cp = 0x30A1; cp <= 0x30F6; cp++) push(`uni${cp.toString(16).toUpperCase()}`);
          push('uni30FC');
        }
        break;
      }
      case 'jp_kanji1':
        (glist['日文包-漢字#1'] || []).forEach(push);
        break;
      default:
        break;
    }
  }

  parseCustomChars(customText).forEach(push);
  return result;
}
