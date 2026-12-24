// Map only known expressions. Preserve unrecognized restrictions for clarification.
const dictionary: Record<string, string> = {
  आधे: "aadhe",
  आधा: "aadha",
  घंटे: "ghante",
  घंटा: "ghanta",
  बजट: "budget",
  तक: "tak",
  सस्ती: "cheap",
  मुझे: "mujhe",
  चाहिये: "chahiye",
  शाकाहारी: "veg",
  सस्ता: "cheap",
  मंगवा: "mangwa",
  मसाला: "masala",
  मटर: "matar",
  रोटी: "roti",
  मछली: "fish",
  बिना: "bina",
  तेज: "spicy",
  हाँ: "haan",
  हां: "haan",
  नहीं: "nahi",
  नही: "nahi",
  बिल्कुल: "bilkul",
  बिलकुल: "bilkul",
  एक: "ek",
  दो: "do",
  तीन: "teen",
  चार: "four",
  पाँच: "five",
  दस: "ten",
  कर: "kar",
  दे: "de",
  दोसा: "dosa",
  डोसा: "dosa",
  इडली: "idli",
  चावल: "rice",
  बिरयानी: "biryani",
  पनीर: "paneer",
  चिकन: "chicken",
  अंडा: "egg",
  अंडे: "egg",
  दूध: "dairy",
  डेयरी: "dairy",
  सोया: "soy",
  ग्लूटेन: "gluten",
  वेज: "veg",
  जैन: "jain",
  मूंगफली: "peanut",
  मूँगफली: "peanut",
  के: "ke",
  अंदर: "andar",
  रुपये: "rupees",
  रुपए: "rupees",
  मिनट: "minutes",
  तीखा: "spicy",
  मसालेदार: "spicy",
  कम: "kam",
  हल्का: "light",
  नाश्ता: "breakfast",
  खाना: "food",
  सुझाओ: "suggest",
  बताओ: "suggest",
  ऑर्डर: "order",
  मंगाओ: "order",
  हटा: "hata",
  जोड़ो: "add",
  पहला: "first",
  दूसरा: "second",
  तीसरा: "third",
  और: "and",
  मत: "mat",
  रद्द: "cancel",
  एलर्जी: "allergy",
  से: "se",
  की: "ki",
  जगह: "jagah",
  उसकी: "uski",
  वाला: "wala",
  डाल: "daal",
  कुछ: "kuch",
  चाहिए: "chahiye",
  कहाँ: "where",
  मेरा: "my",
  है: "hai",
};
export function translate(text: string) {
  return text
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .replace(/[।]/g, "")
    .replace(/[\u0900-\u097f]+/g, (w) => dictionary[w] ?? w)
    .replace(/\b(sasta|sasti|saste|sabse sasta|sabse sasti)\b/g, "cheaper")
    .replace(/\b(jaldi|jaldi se|fatafat)\b/g, "quick")
    .replace(/\b(dusra|doosra|dusri|doosri)\b/g, "second")
    .replace(/\b(teesra|tisra|teesri)\b/g, "third")
    .replace(/\b(pehli|pahla|pehle)\b/g, "first")
    .replace(/\b(shakahari|shakaahari)\b/g, "vegetarian")
    .replace(/\b(pandra|pandrah) minute/g, "15 minute")
    .replace(/\b(nhi|nahin)\b/g, "nahi")
    .replace(/\bbilkul bhi\b/g, "bilkul")
    .replace(/\b(daal|dal) dena\b/g, "add")
    .replace(/\b(moongfali|mungfali|moongphali)\b/g, "peanut")
    .replace(/\bdoodh\b/g, "dairy")
    .replace(/\banda\b/g, "egg")
    .replace(/\b(halka|halki)\b/g, "light")
    .replace(/\b(kam (teekha|spicy)|teekha kam)\b/g, "less spicy")
    .replace(/\b(teekha|tikha|teekhi)\b/g, "spicy")
    .replace(/\b(sujhao|batao|dikhao|bata|sujha)\b/g, "suggest")
    .replace(/\b(nashta|naashta)\b/g, "breakfast")
    .replace(/\b([a-z]+) (?:ke bina|se allergy|ki allergy)\b/g, "without $1")
    .replace(/\bbina\b/g, "without")
    .replace(/\b(aur|ya)\b/g, "and")
    .replace(
      /\b(\w+) (?:wala )?hata (?:de|do) and (?:uski )?jagah /,
      "swap $1 for ",
    )
    .replace(/^(?:bhai |mujhe |mere liye )+/, "")
    .replace(/^((?:ek|do|teen|\d+)) kar (?:de|do)/, "make it $1")
    .replace(/^(?:my )?order (?:kahan|where) hai/, "status")
    .replace(/^(?:my )?order cancel kar (?:de|do)$/, "cancel my order")
    .replace(/\b(\d+) (?:rupees )?(?:se kam|tak)\b/g, "within $1")
    .replace(/\b(mangwa|mangao)\b/g, "order")
    .replace(/\s+/g, " ")
    .trim();
}
