import {
  AIDifficulty,
  GameEvent,
  GameMode,
  GameState,
  GameVariant,
  getNoProgressLimit,
  PieceType,
  Side,
  TerrainTheme,
} from './types';

export interface CharacterProfile {
  side: Side;
  type: PieceType;
  rank: number;
  char: string;
  company: string;
  name: string;
  title: string;
  catchphrase: string;
  bio: string;
  specialNote: string;
}

export interface AIPersona {
  difficulty: AIDifficulty;
  name: string;
  title: string;
  badge: string;
  description: string;
  quote: string;
}

export interface TerrainMeta {
  theme: TerrainTheme;
  name: string;
  subtitle: string;
  description: string;
  accent: string;
  bgmName: string;
}

export interface SkitLine {
  speaker: string;
  side: Side | 'narrator';
  role: string;
  text: string;
}

export interface SettlementSummary {
  stamp: string;
  grade: string;
  headline: string;
  verdict: string;
  mvpTitle: string;
  mvpText: string;
}

export const COMPANY_NAMES: Record<Side, string> = {
  red: '霸王集團',
  black: '漢王科技',
};

export const CHARACTER_ROSTER: CharacterProfile[] = [
  // Red: 霸王集團
  {
    side: 'red',
    type: 'general',
    rank: 7,
    char: '帥',
    company: '霸王集團',
    name: '項總董事長',
    title: '畫大餅慣老闆',
    catchphrase: '「今年共體時艱，明年大家一起上市敲鐘！」',
    bio: '開口閉口「狼性」與「格局」，最愛禮拜五下午 5:58 開全員同步會。唯獨遇到提離職的實習生會腿軟。',
    specialNote: '害怕：兵 / 卒（掀桌離職信威力 MAX）',
  },
  {
    side: 'red',
    type: 'advisor',
    rank: 6,
    char: '仕',
    company: '霸王集團',
    name: '范特助',
    title: '金牌馬屁精特助',
    catchphrase: '「董事長英明！這餅畫得又圓又香！」',
    bio: '隨身攜帶無限續杯拍馬屁手冊與平板，專門幫董事長擋下所有基層的加薪申請。',
    specialNote: '專長：把加班美化成「職涯加速」',
  },
  {
    side: 'red',
    type: 'elephant',
    rank: 5,
    char: '相',
    company: '霸王集團',
    name: '張資深顧問',
    title: '養生保溫杯仙人',
    catchphrase: '「這問題嘛…等我喝口枸杞茶再說。」',
    bio: '在公司待了十八年沒寫過一行文件，但誰都動不了他。手裡的巨型保溫杯是鎮司之寶。',
    specialNote: '專長：已讀不回 & 準時 17:59 消失',
  },
  {
    side: 'red',
    type: 'chariot',
    rank: 4,
    char: '俥',
    company: '霸王集團',
    name: '龍業務部長',
    title: '橫衝直撞 KPI 戰車',
    catchphrase: '「讓開！客戶剛說預算增加三成！」',
    bio: '騎著改裝辦公戰車橫掃會議室，開會從不踩煞車，連簡報都可以開到時速 120。',
    specialNote: '專長：先斬後奏接不可能的案子',
  },
  {
    side: 'red',
    type: 'horse',
    rank: 3,
    char: '傌',
    company: '霸王集團',
    name: '陳跨部 PM',
    title: '跨部門甩鍋大師',
    catchphrase: '「這需求很簡單啦，應該只要改兩行吧？」',
    bio: '戴著馬頭造型安全帽與耳麥，隨身攜帶不沾鍋平底鍋，專門把黑鍋精準甩到鄰部門頭上。',
    specialNote: '專長：用「再評估一下」無限拖延',
  },
  {
    side: 'red',
    type: 'cannon',
    rank: 2,
    char: '炮',
    company: '霸王集團',
    name: '林遠端工程師',
    title: '隔山打牛冷箭王',
    catchphrase: '「在我電腦上會跑啊（遠端靜音中）」',
    bio: '常年躲在 Slack 頭像後面放冷箭，最愛隔著一個同事把 Bug 精準砲轟給對面主管。',
    specialNote: '絕招：隔一子轟殺全場！不可貼臉打人',
  },
  {
    side: 'red',
    type: 'soldier',
    rank: 1,
    char: '兵',
    company: '霸王集團',
    name: '小王實習生',
    title: '過勞想掀桌菜鳥',
    catchphrase: '「再叫我改第 18 版，我真的要提離職了！」',
    bio: '黑眼圈比薪水袋還厚，左手拿冰美式右手捏離職信。平常誰都敢踩他，但總裁最怕他翻臉。',
    specialNote: '逆襲被動：一擊帶走對方董事長「帥／將」！',
  },

  // Black: 漢王科技
  {
    side: 'black',
    type: 'general',
    rank: 7,
    char: '將',
    company: '漢王科技',
    name: '劉執行長',
    title: '微管理情緒老闆',
    catchphrase: '「大家是一家人，但報表今晚必須交！」',
    bio: '信奉「沒有解決不了的需求，只有不夠晚的宵夜」，每天凌晨兩點在群組發「收到請回 +1」。',
    specialNote: '害怕：兵 / 卒（勞動部投訴書警告）',
  },
  {
    side: 'black',
    type: 'advisor',
    rank: 6,
    char: '士',
    company: '漢王科技',
    name: '蕭幕僚長',
    title: 'PPT 美化特助',
    catchphrase: '「這個風險我們先放進附錄第三頁。」',
    bio: '能夠在三分鐘內把虧損 50% 的簡報改成「負成長空間巨大」，是執行長最信賴的左膀右臂。',
    specialNote: '專長：雙面逢迎 & 精準轉達老闆脾氣',
  },
  {
    side: 'black',
    type: 'elephant',
    rank: 5,
    char: '象',
    company: '漢王科技',
    name: '張首席架構師',
    title: '太極佛系資深顧問',
    catchphrase: '「這套祖傳代碼不能動，動了公司會停電。」',
    bio: '穿著寬鬆道袍喝人蔘茶的老江湖，任何需求到了他這裡都能微笑打出「下季再評估」。',
    specialNote: '專長：用十頁架構圖讓大家不敢再問',
  },
  {
    side: 'black',
    type: 'chariot',
    rank: 4,
    char: '車',
    company: '漢王科技',
    name: '韓衝鋒營運長',
    title: '直線推進狂戰士',
    catchphrase: '「別講流程了，今晚直接上線！」',
    bio: '永遠在開快車，把測試環境當正式環境用，卻意外每次都讓營收飆升。',
    specialNote: '專長：把三個月專案壓成三天衝刺',
  },
  {
    side: 'black',
    type: 'horse',
    rank: 3,
    char: '馬',
    company: '漢王科技',
    name: '周產品總監',
    title: '花式改規格 PM',
    catchphrase: '「剛剛突然想到一個超棒的小改動！」',
    bio: '手握特製黑鍋盾牌，總能在上線前一天靈感大爆發，讓全團隊通宵陪他圓夢。',
    specialNote: '專長：無縫甩鍋 & 會議無限延長',
  },
  {
    side: 'black',
    type: 'cannon',
    rank: 2,
    char: '包',
    company: '漢王科技',
    name: '陳資安砲手',
    title: '狙擊型遠端大神',
    catchphrase: '「我只是順手掃了一下權限，別慌。」',
    bio: '藏身在三層螢幕之後的冷面砲手，只要隔著一位同事架好砲台，再大的主管也能轟到飛上天。',
    specialNote: '絕招：隔一子轟殺全場！（開盲炮小心誤殺同事）',
  },
  {
    side: 'black',
    type: 'soldier',
    rank: 1,
    char: '卒',
    company: '漢王科技',
    name: '阿強工讀生',
    title: '時薪戰神逆襲者',
    catchphrase: '「加班費沒結清前，誰來都沒用！」',
    bio: '領最少的錢扛最多的鍋，內心早已把公司組織圖背成復仇名單，專等董事長走神的那一刻。',
    specialNote: '逆襲被動：一擊帶走對方董事長「帥／將」！',
  },
];

export const AI_PERSONAS: Record<AIDifficulty, AIPersona> = {
  easy: {
    difficulty: 'easy',
    name: '實習菜鳥阿明',
    title: '剛報到兩天的迷糊新人',
    badge: '簡單',
    description: '常常把「炮」當成普通棋子推，偶爾還會忘記自己在連吃，最適合輕鬆爆笑熱身。',
    quote: '「前輩…這個棋翻開會扣薪水嗎？」',
  },
  normal: {
    difficulty: 'normal',
    name: '爆肝組長老王',
    title: '經驗豐富的社畜老鳥',
    badge: '普通',
    description: '懂得基本子力交換、保護大官與翻棋風險評估，偶爾會為了喝一口咖啡漏算一手。',
    quote: '「打完這局，我還有三份週報要生出來…」',
  },
  hard: {
    difficulty: 'hard',
    name: '腹黑總監曹董',
    title: '笑裡藏刀的績效殺手',
    badge: '困難',
    description: '搭載 Expectimax 機率翻棋估值與三層 Alpha-Beta 搜尋，算準每一口餅與每一顆冷箭！',
    quote: '「這場棋決定你今年的年終係數，請便。」',
  },
};

export const TERRAIN_META: Record<TerrainTheme, TerrainMeta> = {
  valley: {
    theme: 'valley',
    name: '翠綠山谷',
    subtitle: '員工旅遊團建戰場',
    description: '陽光草坡、淺溪木橋與營帳微風，說是團建烤肉，其實是搶奪年度預算。',
    accent: '#4ec97c',
    bgmName: '山谷輕快竹笛古箏',
  },
  chibi: {
    theme: 'chibi',
    name: '赤壁熔岩谷',
    subtitle: 'Q4 結算修羅場',
    description: '玄武岩崖壁、熾熱岩漿河與上昇火星，彷彿年底趕專案時爆炸的伺服器機房。',
    accent: '#ff6f3c',
    bgmName: '赤壁熱血戰鼓琵琶',
  },
  snow: {
    theme: 'snow',
    name: '雪原古關',
    subtitle: '裁員寒冬前線',
    description: '蒼白雪峰、冰封溪河與烽火松影，連年終獎金都被凍成冰塊的寂靜邊關。',
    accent: '#6cc8ff',
    bgmName: '雪原空靈古琴風鈴',
  },
};

export function getCharacterProfile(side: Side, type: PieceType): CharacterProfile {
  return (
    CHARACTER_ROSTER.find((c) => c.side === side && c.type === type) ??
    CHARACTER_ROSTER[0]
  );
}

export function getIntroSkit(
  mode: GameMode,
  difficulty: AIDifficulty,
  terrain: TerrainTheme,
  variant: GameVariant = 'dark'
): SkitLine[] {
  const tMeta = TERRAIN_META[terrain];
  const ai = AI_PERSONAS[difficulty];

  if (variant === 'xiangqi') {
    if (mode === 'pvp') {
      return [
        {
          speaker: '旁白 HR',
          side: 'narrator',
          role: '團建總裁判',
          text: `歡迎來到【${tMeta.name}】楚河漢界大盤戰場！兩家公司 32 位社畜全軍正式列陣，今天來場正統標準象棋決戰！`,
        },
        {
          speaker: '項總董事長',
          side: 'red',
          role: '霸王集團',
          text: '紅方先手搶攻！車馬炮全數壓境，今天不把對面將軍絕殺，茶水間咖啡豆預算就全歸我們霸王集團！',
        },
        {
          speaker: '劉執行長',
          side: 'black',
          role: '漢王科技',
          text: '少畫大餅！九宮格防線已經就位，提醒兩位：王不見王、禁送將，保護好自家董事長別被當場簽離職單！',
        },
      ];
    }

    return [
      {
        speaker: '旁白 HR',
        side: 'narrator',
        role: '戰場廣播',
        text: `【${tMeta.name}】楚河漢界標準大盤開戰！今天的對手是 ${ai.name}（${ai.badge}），兩軍 32 名員工已列陣完畢！`,
      },
      {
        speaker: ai.name,
        side: 'black',
        role: ai.title,
        text: `${ai.quote} 敢跨過楚河漢界，就讓你見識正統象棋的職場鐵拳！`,
      },
      {
        speaker: '實習生小王',
        side: 'red',
        role: '霸王集團先鋒',
        text: '你執紅先手搶攻！車直、馬日、炮隔子，記得死守九宮保護董事長別被將軍絕殺——等我過了河就能左右橫掃全場啦！',
      },
    ];
  }

  if (mode === 'pvp') {
    return [
      {
        speaker: '旁白 HR',
        side: 'narrator',
        role: '團建主持人',
        text: `歡迎來到【${tMeta.name}】！${tMeta.description}`,
      },
      {
        speaker: '項總董事長',
        side: 'red',
        role: '霸王集團',
        text: '今天的暗棋決定明年的茶水間咖啡豆預算，誰敢輸我就讓誰寫檢討報告！',
      },
      {
        speaker: '劉執行長',
        side: 'black',
        role: '漢王科技',
        text: '笑死，我們漢王連零食櫃都升級了！兩位玩家請輪流翻棋，首翻定陣營，先打飛對方全公司者勝！',
      },
    ];
  }

  return [
    {
      speaker: '旁白 HR',
      side: 'narrator',
      role: '戰場廣播',
      text: `地點：【${tMeta.name}】— ${tMeta.subtitle}。今天的對手是 ${ai.name}（${ai.badge}）！`,
    },
    {
      speaker: ai.name,
      side: 'black',
      role: ai.title,
      text: ai.quote,
    },
    {
      speaker: '實習生小王',
      side: 'red',
      role: '社畜代表',
      text: '別怕，先翻開第一顆棋決定你站在哪家公司！要是抽到小兵也別灰心，離職信專剋董事長！',
    },
  ];
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getBanterForEvent(
  event: GameEvent,
  _state: GameState,
  _mode: GameMode,
  _difficulty: AIDifficulty
): { target: 'actor' | 'captured' | 'corner'; text: string; speaker: string; side: Side } | null {
  const actorProf = getCharacterProfile(event.actorPiece.side, event.actorPiece.type);

  if (event.wasFirstFlip) {
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        `打卡上班啦！今天我就是【${actorProf.company}】的第一棒！`,
        `誰叫我起床的？喔是開會啊…那我先站這好了！`,
        `叮咚！${actorProf.company} 正式開戰，咖啡先來一杯！`,
      ]),
    };
  }

  if (event.wasCheckmate) {
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        '將軍絕殺！董事長別跑了，這份離職單請立刻簽名蓋章！！',
        '九宮格全面封鎖！對面老闆無路可退，今天全員提早下班！',
        '絕殺收工！這一手直接寫進年度最佳 KPI 案例！！',
      ]),
    };
  }

  if (event.causedCheck) {
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        '將軍！緊急會議警報響起，對面董事長快叫特助護駕啊！',
        '將軍啦！老闆你辦公桌著火了，還不快移駕九宮格躲起來！',
        '叮叮叮——將軍警告！請對手立即啟動危機處理 SOP 護駕！',
      ]),
    };
  }

  if (event.wasFriendlyFire && event.capturedPiece) {
    const defProf = getCharacterProfile(event.capturedPiece.side, event.capturedPiece.type);
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        `完蛋啦！盲炮直接把自家【${defProf.char}】轟去下班了…這月績效扣光！`,
        `抱歉抱歉手滑了！${defProf.name} 你先去旁邊休息區喝茶嘿！`,
        `喔喔誤傷自己人！HR 等一下可以當作沒看見嗎？`,
      ]),
    };
  }

  if (event.wasSoldierKillsGeneral) {
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        '受夠畫大餅啦！這封離職信送你上西天！！',
        '實習生反擊！今天換你去茶水間反省人生！',
        '下班革命成功！董事長再見不送～',
      ]),
    };
  }

  if (event.wasHighRankCannonKill && event.capturedPiece) {
    const defProf = getCharacterProfile(event.capturedPiece.side, event.capturedPiece.type);
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        `隔山打牛直接轟飛【${defProf.char}】！遠端上班就是這麼香！`,
        `這一記冷箭名為「回覆所有人」，接好吧！`,
        `報告！成功把${defProf.title}炸去摸魚休息區！`,
      ]),
    };
  }

  if (event.chainDepth >= 2) {
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        `連吃 ${event.chainDepth} 殺！今天 KPI 直接提前達標！`,
        `停不下來啦！誰還有鍋一起上！`,
      ]),
    };
  }

  if (event.move.kind === 'capture' && event.capturedPiece) {
    if (!event.isKeyMoment && Math.random() > 0.65) return null;
    const defProf = getCharacterProfile(event.capturedPiece.side, event.capturedPiece.type);
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        `${defProf.name}，這份報表給你，先去休息區躺平吧！`,
        `幫你打卡下班囉～不客氣！`,
        `這就是加班經驗值的差距！`,
        `感謝贊助今日 KPI 進度！`,
      ]),
    };
  }

  if (event.move.kind === 'flip' && Math.random() < 0.35) {
    return {
      target: 'actor',
      speaker: actorProf.name,
      side: event.actorPiece.side,
      text: pick([
        actorProf.catchphrase,
        '哎唷，剛剛夢到加薪…什麼，又要開會？',
        '報告！我剛剛只是在閉眼思考架構…',
      ]),
    };
  }

  return null;
}

export const UNDO_QUOTES = [
  '哎唷～主管突然說「剛才那句當我沒說」啦！',
  '時光倒流術！這手棋算草稿，不算正式版！',
  '版本退回 v1.0，大家當作什麼都沒發生！',
];

export const IDLE_QUOTES = [
  '快下快下，再拖下去要錯過最後一班捷運了！',
  '咖啡都涼了，老闆在背後偷看你的螢幕喔！',
  '提示：滑鼠移到棋子上可以看到大家的職場黑歷史～',
];

export function getSettlementSummary(
  state: GameState,
  mode: GameMode,
  difficulty: AIDifficulty
): SettlementSummary {
  const redCaptured = state.capturedOrder.red.length;
  const blackCaptured = state.capturedOrder.black.length;
  const isXiangqi = state.variant === 'xiangqi';
  const noProgressLimit = getNoProgressLimit(state.variant);

  if (state.winner === 'draw') {
    const isLimitDraw = state.winReason === 'fifty_move_rule';
    const headline = isLimitDraw
      ? isXiangqi
        ? `連續 60 回合（${noProgressLimit} 步）無吃子 — 楚河漢界握手言和！`
        : '連續 50 步和平摸魚 — 自動判和！'
      : '雙方握手言和，直接下班吃熱炒！';
    return {
      stamp: '會議無限延期',
      grade: 'B',
      headline,
      verdict: isXiangqi
        ? '楚河漢界攻守僵持不下，兩邊董事長宣佈休兵，把 KPI 爭議留到下季董事會再議！'
        : '誰也說服不了誰，決議把問題留給下個月的跨部門同步會再繼續討論。',
      mvpTitle: '最會摸魚獎',
      mvpText: `本局共 ${state.turnNumber} 回合，紅方下班 ${redCaptured} 人、黑方下班 ${blackCaptured} 人。`,
    };
  }

  const p1Side = state.playerSides.p1 ?? 'red';
  const humanWon = mode === 'pve' && state.winner === p1Side;
  const winCompany = state.winner ? COMPANY_NAMES[state.winner] : '神秘公司';

  if (mode === 'pvp') {
    const reasonText =
      state.winReason === 'checkmate'
        ? '將軍絕殺！對手董事長被迫當場簽下離職單'
        : state.winReason === 'stalemate'
        ? '困斃！對手全公司被封鎖無路可退'
        : state.winReason === 'resigned'
        ? '對手當場甩出辭呈投降'
        : state.winReason === 'no_moves'
        ? '對手全體員工卡死無路可走'
        : '對手全員被迫打卡下班';
    const stamp =
      state.winReason === 'checkmate'
        ? '將軍絕殺制霸'
        : state.winReason === 'stalemate'
        ? '全司封鎖完勝'
        : '年度冠軍部門';
    return {
      stamp,
      grade: 'S+',
      headline: `${winCompany} 制霸全場！`,
      verdict: `${reasonText}！獲勝方正式贏得茶水間永久咖啡豆支配權！`,
      mvpTitle: '戰績統計',
      mvpText: `共歷經 ${state.turnNumber} 回合 ｜ 紅方陣亡 ${redCaptured} 人 ｜ 黑方陣亡 ${blackCaptured} 人`,
    };
  }

  const ai = AI_PERSONAS[difficulty];
  if (humanWon) {
    const isCheckmate = state.winReason === 'checkmate';
    const isStalemate = state.winReason === 'stalemate';
    const stamp = isCheckmate
      ? '將軍絕殺核准'
      : isStalemate
      ? '困斃封鎖核准'
      : '特優升職核准';
    const headline = isCheckmate
      ? `將軍絕殺！恭喜擊敗 ${ai.name}！`
      : isStalemate
      ? `困斃完封！恭喜擊敗 ${ai.name}！`
      : `恭喜擊敗 ${ai.name}！`;
    const baseVerdict =
      difficulty === 'hard'
        ? '連腹黑總監都被你打到去茶水間寫檢討書，明年頭香加薪非你莫屬！'
        : difficulty === 'normal'
        ? '成功讓爆肝組長老王乖乖打卡下班，今晚你不用加班！'
        : '輕鬆教育實習菜鳥阿明，順便領走了今日份的雞排津貼！';
    const verdict = isCheckmate
      ? `將軍絕殺！對手董事長被迫當場簽下離職單！${baseVerdict}`
      : isStalemate
      ? `困斃！對手全公司被徹底封鎖無路可退！${baseVerdict}`
      : baseVerdict;
    return {
      stamp,
      grade: difficulty === 'hard' ? 'S++' : difficulty === 'normal' ? 'S' : 'A',
      headline,
      verdict,
      mvpTitle: '社畜奇蹟',
      mvpText: `${winCompany} 勝出 ｜ 共 ${state.turnNumber} 回合 ｜ 成功送對手 ${
        state.winner === 'red' ? blackCaptured : redCaptured
      } 人去休息區摸魚！`,
    };
  }

  const isCheckmateLoss = state.winReason === 'checkmate';
  const isStalemateLoss = state.winReason === 'stalemate';
  return {
    stamp: isCheckmateLoss
      ? '遭到將軍絕殺'
      : isStalemateLoss
      ? '全司慘遭困斃'
      : '留校察看加班',
    grade: 'C-',
    headline: isCheckmateLoss
      ? `慘遭 ${ai.name} 將軍絕殺！`
      : isStalemateLoss
      ? `慘遭 ${ai.name} 全面困斃！`
      : `慘遭 ${ai.name} 職場碾壓！`,
    verdict: isCheckmateLoss
      ? '自家董事長在九宮格無路可退，被迫簽下離職單…先去茶水間喝杯冰美式，再殺回來雪恥！'
      : isStalemateLoss
      ? '全公司被對手徹底封鎖無路可退，連摸魚的縫隙都沒留！重整陣型再戰一局！'
      : difficulty === 'hard'
      ? '總監笑著拍拍你的肩：「這局表現很有進步空間，週報記得補上。」'
      : '別氣餒，先去場邊休息區喝杯冰美式，再戰一局把 KPI 討回來！',
    mvpTitle: '復盤統計',
    mvpText: `對手 ${winCompany} 勝出 ｜ 共 ${state.turnNumber} 回合 ｜ 你方被送下班 ${
      p1Side === 'red' ? redCaptured : blackCaptured
    } 人`,
  };
}
