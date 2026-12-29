// Vietnamese text is found by its diacritics. Some words have none ("Ghim sang Output"), so list them here.
// Add a word only if it is not also an English word, and add it when a screen leaks one.
export const DIACRITICS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const PLAIN_WORDS = /(?<![\p{L}-])(ghim|sang|xem|theo|cho|trang|trong|xong|quay)(?![\p{L}-])/iu;
export const VIETNAMESE_PATTERNS = [DIACRITICS, PLAIN_WORDS];
export const isVietnamese = (text) => VIETNAMESE_PATTERNS.some((p) => p.test(text));
