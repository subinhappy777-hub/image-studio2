// 기본 이모지와 유행어 말풍선만 제공하는 내장 스티커 목록
const EMOJI_STICKERS = [
  "🐱", "🐰", "🐻", "🐼",
  "🐸", "🐣", "🦊", "🐶",
  "🦄", "🐹", "🎀", "💖"
].map(emoji => ({
  id: `emoji-${emoji}`,
  kind: "emoji",
  emoji,
  name: emoji,
  category: "emoji"
}));

const FACE_EMOJI_STICKERS = [
  "😀", "😃", "😆", "😂", "🥹", "😍",
  "😎", "🤩", "😴", "😭", "😡", "😜",
  "😊", "🤔", "🥳", "😇"
].map(emoji => ({
  id: `face-emoji-${emoji}`,
  kind: "emoji",
  emoji,
  name: emoji,
  category: "emojiFaces"
}));

const SPEECH_STICKERS = [
  "완전 럭키비키잖아 🍀",
  "폼 미쳤다 🔥",
  "오히려 좋아 😎",
  "이거 실화냐?",
  "오늘도 갓생 ✨",
  "너무 귀여워 💗",
  "그 잡채 💅",
  "레전드 인정",
  "내가 제일 잘 나가",
  "어쩔티비",
  "억울하면 출세하라",
  "궁금하면 500원"
].map((text, index) => ({
  id: `speech-${index}`,
  kind: "speech",
  text,
  name: text,
  category: "speech"
}));

export const BUILTIN_STICKERS = {
  emoji: EMOJI_STICKERS,
  emojiFaces: FACE_EMOJI_STICKERS,
  speech: SPEECH_STICKERS
};

export function getStickersByCategory() {
  return {
    emoji: BUILTIN_STICKERS.emoji,
    emojiFaces: BUILTIN_STICKERS.emojiFaces,
    speech: BUILTIN_STICKERS.speech
  };
}

export function getAllBuiltinStickers() {
  return [
    ...BUILTIN_STICKERS.emoji,
    ...BUILTIN_STICKERS.emojiFaces,
    ...BUILTIN_STICKERS.speech
  ];
}
