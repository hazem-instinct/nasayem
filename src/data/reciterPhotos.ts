/* صور القراء: مابنحطّش صورة من مصدر مش واضح. لحد ما يبقى فيه مصدر متفق عليه،
   القايمة فاضية والتطبيق بيرسم دايرة بحرف من الاسم — مفيش مكان فاضي في أي حال. */
export const RECITER_PHOTOS: Record<string, string> = {};

export function reciterPhoto(id: string): string | undefined {
    return RECITER_PHOTOS[id];
}

/** الحرف اللي في الدايرة: أول حرف من الاسم، ولو الاسم «عبد ...» بناخد أول حرف من اللي بعده
 *  عشان نص القراء مش يبقوا كلهم «ع». */
export function reciterInitial(name: string): string {
    const words = name.replace(/[()«»]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '؟';
    if (words[0] === 'عبد' && words[1]) {
        const next = words[1].replace(/^ال/, '');
        return (next.charAt(0) || words[0].charAt(0));
    }
    return words[0].charAt(0);
}
