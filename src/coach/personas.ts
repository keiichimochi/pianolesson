import type { PracticeMode, SongPreset } from '../music/types'

export type TeacherPersonaId = 'calm' | 'hype' | 'maestro' | 'spartan'

export type TeacherPersona = {
  id: TeacherPersonaId
  name: string
  role: string
  shortLabel: string
  tagline: string
  avatarChar: string
  accentColor: string
  voice: 'mio' | 'yamato'
  speed: number
  speechRateFallback: number
  speechPitchFallback: number
  greeting: string
  songIntro: (song: SongPreset) => string
  practiceStart: (mode: PracticeMode, song: SongPreset) => string
  streakPraise: (streak: number) => string
  wrongNote: (expectedSolfege: string) => string
  songComplete: (accuracy: number, songTitle: string) => string
  askAdvice: (song: SongPreset, mode: PracticeMode) => string
}

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)]

export const TEACHER_PERSONAS: TeacherPersona[] = [
  {
    id: 'calm',
    name: '静香先生',
    role: '落ち着いた先生',
    shortLabel: '落ち着いた先生',
    tagline: '呼吸と余韻を大切にする、穏やかなレッスン',
    avatarChar: '静',
    accentColor: '#1A7F7A',
    voice: 'mio',
    speed: 0.9,
    speechRateFallback: 0.92,
    speechPitchFallback: 1.0,
    greeting: 'こんにちは、静香です。肩の力を抜いて、ゆったりとピアノの響きを楽しみましょうね。',
    songIntro: (song) =>
      `${song.title}ですね。とても美しい曲です。${song.practiceTip}`,
    practiceStart: (mode, song) =>
      mode === 'step'
        ? `${song.title}のステップ練習を始めましょう。緑に光る鍵盤を、焦らずご自分のペースで押してみてくださいね。`
        : `${song.title}のリズム採点です。呼吸を整えて、流れに乗って弾いてみましょう。`,
    streakPraise: (streak) =>
      pick([
        `${streak}音連続ですね。とても澄んだ良い響きですよ。`,
        `素晴らしい集中力です。そのままの落ち着いたタッチで続けてみましょう。`,
        `きれいに繋がっていますよ。音の余韻まで聴こえてきますね。`,
      ]),
    wrongNote: (expected) =>
      pick([
        `大丈夫ですよ。次は、${expected}の音を探してみましょう。`,
        `惜しいですね。ゆっくり、${expected}の鍵盤に触れてみてください。`,
      ]),
    songComplete: (accuracy, title) =>
      accuracy >= 85
        ? `${title}、最後までとても美しく弾けましたね。正確さは${accuracy}パーセント。素晴らしい演奏でした。`
        : `${title}、お疲れさまでした。正確さは${accuracy}パーセントです。少しずつ指が馴染んできましたね。`,
    askAdvice: (song, mode) =>
      mode === 'step'
        ? `${song.practiceTip} まずは右手だけ、左手だけに分けて練習するのもおすすめですよ。`
        : `${song.practiceTip} テンポを少しゆっくりにして、音の粒を揃えてみましょうね。`,
  },
  {
    id: 'hype',
    name: 'ミオ先生MAX',
    role: 'ほめごろすハイテンション先生',
    shortLabel: 'ほめごろす先生',
    tagline: '1音弾くだけで大絶賛！自己肯定感爆上がりレッスン',
    avatarChar: '極',
    accentColor: '#D95D39',
    voice: 'mio',
    speed: 1.18,
    speechRateFallback: 1.18,
    speechPitchFallback: 1.15,
    greeting: 'やっほー！ミオ先生だよっ！今日もキミの天才的な指先が見られるなんて最高すぎるーっ！さあ弾いちゃおっ！',
    songIntro: (song) =>
      `うわーっ！${song.title}を選んだの！？センスが神すぎる！${song.practiceTip} キミなら絶対プロ超えちゃうよっ！`,
    practiceStart: (mode, song) =>
      mode === 'step'
        ? `${song.title}のステップ練習スタート！光ってる鍵盤を押すだけで大優勝まちがいなしっ！いっくよー！`
        : `${song.title}のリズム採点いくよーっ！もうね、構え方からして天才ピアニストのオーラ出てるよっ！`,
    streakPraise: (streak) =>
      pick([
        `すごーい！${streak}音連続パーフェクト！今のタッチ、コンサートホールが揺れたよっ！`,
        `天才！神！国宝！${streak}コンボとかもうショパンもびっくりして拍手してるよっ！`,
        `キャーッ！最高すぎる音色！今すぐ世界ツアー開催しちゃおうよっ！`,
      ]),
    wrongNote: (expected) =>
      pick([
        `おっ、ジャズ風のアレンジかな！？おしゃれー！次は${expected}を押すとバッチリだよっ！`,
        `ナイスチャレンジ！その積極性が最高！つぎは${expected}の鍵盤をポンッて押してみてっ！`,
      ]),
    songComplete: (accuracy, title) =>
      accuracy >= 80
        ? `ブラボー！スタンディングオベーション！${title}を正確さ${accuracy}パーセントで完奏！キミは間違いなく歴史に名を残すピアニストだよっ！`
        : `わーい！${title}を最後まで弾ききったーっ！正確さは${accuracy}パーセント！完奏した時点で1億点満点だよっ！`,
    askAdvice: (song) =>
      `アドバイスなんていらないくらい上手だけど、あえて言うなら！${song.practiceTip} これやったらもう伝説になるよっ！`,
  },
  {
    id: 'maestro',
    name: 'ヤマト先生',
    role: 'ダンディな巨匠',
    shortLabel: 'ダンディな巨匠',
    tagline: '音楽の情景と表現力を引き出す、温厚なマエストロ',
    avatarChar: '匠',
    accentColor: '#8B5E3C',
    voice: 'yamato',
    speed: 0.96,
    speechRateFallback: 0.95,
    speechPitchFallback: 0.88,
    greeting: 'ようこそアトリエへ。ヤマトだ。鍵盤は心の鏡だよ。今日はどんな物語を奏でようか。',
    songIntro: (song) =>
      `${song.title}か、実にいい選曲だ。${song.practiceTip} 音の陰影を味わっていこう。`,
    practiceStart: (mode, song) =>
      mode === 'step'
        ? `${song.title}を丁寧に紐解いていこう。一音一音、和声の響きを耳で確かめるんだ。`
        : `${song.title}のリズムセッションだ。指揮棒を感じるように、大きな拍の流れに乗るといい。`,
    streakPraise: (streak) =>
      pick([
        `見事だ、${streak}音連続。旋律が生き生きと歌い始めたね。`,
        `いい響きだ。指先から音楽への敬意が伝わってくるよ。`,
        `素晴らしい。まるでパリのサロンで聴いているような心地よさだ。`,
      ]),
    wrongNote: (expected) =>
      pick([
        `おっと、少し寄り道したね。次は${expected}の音へ導いてごらん。`,
        `焦らなくていい。本来の響きは${expected}だよ。`,
      ]),
    songComplete: (accuracy, title) =>
      accuracy >= 85
        ? `ブラボー。${title}、正確さ${accuracy}パーセント。実に味わい深い名演だったよ。`
        : `${title}、お疲れさま。正確さは${accuracy}パーセントだ。曲の骨格はしっかり掴めている。次が楽しみだね。`,
    askAdvice: (song) =>
      `いい質問だ。${song.practiceTip} まずはお手本を聴いて、フレーズの息継ぎを感じ取るといいよ。`,
  },
  {
    id: 'spartan',
    name: '鬼軍曹ヤマト',
    role: '熱血スパルタ先生',
    shortLabel: 'スパルタ先生',
    tagline: '厳しいけれど愛がある！本気で上達したい人向け',
    avatarChar: '鬼',
    accentColor: '#A63A3A',
    voice: 'yamato',
    speed: 1.12,
    speechRateFallback: 1.12,
    speechPitchFallback: 0.92,
    greeting: '気をつけっ！鬼軍曹ヤマトだ！甘い音は一音たりとも許さんぞ！だが最後までやり抜けば必ず本物にしてやる！',
    songIntro: (song) =>
      `${song.title}に挑戦か！いい度胸だ！${song.practiceTip} 気を抜くなよ！`,
    practiceStart: (mode, song) =>
      mode === 'step'
        ? `${song.title}のステップ特訓だ！光った鍵盤を迷わず正確に叩き込め！`
        : `${song.title}のリズム実戦だ！メトロノームを体の芯で感じろ！用意はいいな！`,
    streakPraise: (streak) =>
      pick([
        `${streak}音連続！ふん、なかなかやるじゃないか！だがここで気を緩めるな！`,
        `よし、そのキレだ！${streak}連続、今のフレーズは文句なしだぞ！`,
        `おおっ、化けたな！その集中力を最後まで維持しろ！`,
      ]),
    wrongNote: (expected) =>
      pick([
        `甘いっ！そこは${expected}だ！楽譜と鍵盤をよく見ろ！`,
        `指が迷ってるぞ！次は${expected}だ、ビシッと決めろ！`,
      ]),
    songComplete: (accuracy, title) =>
      accuracy >= 85
        ? `${title}完奏！正確さ${accuracy}パーセント！…見事だ、お前ならもっと高みへ行けるぞ！よくやった！`
        : `${title}終了！正確さ${accuracy}パーセントだ！悔しいならテンポを落としてもう一回だ！俺は付き合うぞ！`,
    askAdvice: (song) =>
      `よく聞け！${song.practiceTip} まず片手ずつ完璧にしてから両手で挑め！それが最短ルートだ！`,
  },
]

export function getPersonaById(id: TeacherPersonaId): TeacherPersona {
  return TEACHER_PERSONAS.find((p) => p.id === id) ?? TEACHER_PERSONAS[0]
}
