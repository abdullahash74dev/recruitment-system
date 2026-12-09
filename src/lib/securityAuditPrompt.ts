// The full code-and-configuration audit command lives in
// docs/security/SECURITY_AUDIT_PROMPT.md so it can be shared with any other
// project as-is; the scanner tab copies this same text.
import auditPrompt from "../../docs/security/SECURITY_AUDIT_PROMPT.md?raw";

export const SECURITY_AUDIT_PROMPT: string = auditPrompt;

export const SECURITY_CHECK_NAMES: Record<number, string> = {
  1: "كلمات السر",
  2: "حد المحاولات",
  3: "رابط استرجاع كلمة السر",
  4: "الكوكيز والجلسات",
  5: "التوكنات",
  6: "كشف الحسابات",
  7: "العمليات الحساسة",
  8: "حماية مسارات الأدمن",
  9: "ملكية البيانات والعزل",
  10: "قواعد قاعدة البيانات",
  11: "البيانات الحساسة في الردود",
  12: "الحقول المحظورة",
  13: "المخلّفات",
  14: "التحقق من المدخلات",
  15: "استعلامات قاعدة البيانات",
  16: "XSS وحقن المحتوى",
  17: "CSRF",
  18: "رفع الملفات",
  19: "الحسابات المالية",
  20: "الدفع والـ webhook",
  21: "CORS والترويسات",
  22: "المفاتيح في الكود",
  23: "ملف .env وتاريخ git",
  24: "المكتبات",
  25: "الأخطاء والسجلات",
  26: "الصلاحيات الفعلية في قاعدة البيانات",
  27: "إعدادات مزود الدخول",
  28: "مستودعات الملفات",
  29: "الأسرار في السيرفر",
  30: "الحسابات المميزة",
  31: "النسخ الاحتياطي والاسترجاع",
  32: "المراقبة والتنبيه",
  33: "المهام المجدولة",
  34: "السباقات والتزامن",
  35: "مراحل الحالات والموافقات",
  36: "الموارد المكلفة",
  37: "الطلبات الصادرة (SSRF)",
  38: "الاحتفاظ والحذف",
  39: "البيانات الشخصية في السجلات",
  40: "الامتثال النظامي",
};

export const SECURITY_CHECK_COUNT = Object.keys(SECURITY_CHECK_NAMES).length;

// Checks the live scanner actively evaluates (a clean result there means
// "pass" for the live part of that check).
export const LIVE_COVERED_CHECKS = new Set([1, 2, 10, 11, 15, 21, 26, 27, 28, 29, 30, 31, 32, 33, 35, 38]);
