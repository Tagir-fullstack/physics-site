/** Deterministic moderation dictionary; matches words/stems, not arbitrary substrings. */
const fold=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').replace(/ё/g,'е')
const roots=/^(?:бляд\p{L}*|бля|[её]б\p{L}*|еб[аоуыи]\p{L}*|заеб\p{L}*|выеб\p{L}*|наеб\p{L}*|поеб\p{L}*|перееб\p{L}*|уеб\p{L}*|съеб\p{L}*|ху[йеяюи]\p{L}*|нахуй|похуй|охуе\p{L}*|пизд\p{L}*|пезд\p{L}*|сука|суки|сучк\p{L}*|мудак\p{L}*|мудил\p{L}*|гандон\p{L}*|гондон\p{L}*|долбоеб\p{L}*|fuck\p{L}*|shit\p{L}*|bitch\p{L}*|cunt\p{L}*|motherfuck\p{L}*|қотақ\p{L}*|котак\p{L}*|сiг\p{L}*|сіг\p{L}*|шешең\p{L}*)$/u
const aliases:Record<string,string>={a:'а',e:'е',o:'о',p:'р',c:'с',x:'х',y:'у',k:'к','0':'о','3':'з','6':'б','@':'а'}
const translit=/^(?:blya(?:d\w*)?|pizd\w*|huy\w*|khuy\w*|suka|suki|ebat\w*|yebat\w*|zaeb\w*|nahuy|nakhuy)$/u
export function forbiddenLabComment(text:string,extra:string[]=[]):boolean{
 const normalized=fold(text)
 const variants=[normalized,normalized.replace(/[aepocxyk036@]/g,c=>aliases[c]??c)]
 const words=variants.flatMap(s=>s.match(/[\p{L}\p{N}@]+/gu)??[])
 const custom=new Set(extra.map(fold).filter(Boolean))
 if(words.some(word=>roots.test(word)||translit.test(word)||custom.has(word)))return true
 // Catch separated letters without joining ordinary words or sentences.
 const spaced=normalized.replace(/(?<![\p{L}\p{N}])(?:[\p{L}][\s._*-]+){2,}[\p{L}](?![\p{L}\p{N}])/gu,m=>m.replace(/[\s._*-]/g,''))
 return (spaced.match(/[\p{L}]+/gu)??[]).some(word=>roots.test(word)||translit.test(word))
}
export function moderationMessage(warnings:number,blocked:boolean):string{
 if(blocked)return 'Комментирование заблокировано после трёх предупреждений. Обратитесь к администратору.'
 const left=Math.max(0,3-warnings)
 return `Комментарий отклонён целиком: запрещённое слово. ${left>=2?`Осталось ${left} предупреждения`:left===1?'Осталось 1 предупреждение':'Предупреждения закончились'}, затем блокировка комментирования.`
}
