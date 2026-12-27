export type Reciter = { id: string; name: string; folder: string };

// Every folder below was checked against five ayahs (1:1, 2:255, 18:10, 36:1, 114:6)
// on everyayah.com: HTTP 200, audio/mpeg, real file size. Folders that failed were dropped.
export const RECITERS: Reciter[] = [
    { id: 'alafasy', name: 'مشاري راشد العفاسي', folder: 'Alafasy_128kbps' },
    { id: 'basit-murattal', name: 'عبد الباسط عبد الصمد (مرتل)', folder: 'Abdul_Basit_Murattal_64kbps' },
    { id: 'basit-mujawwad', name: 'عبد الباسط عبد الصمد (مجود)', folder: 'Abdul_Basit_Mujawwad_128kbps' },
    { id: 'sudais', name: 'عبد الرحمن السديس', folder: 'Abdurrahmaan_As-Sudais_192kbps' },
    { id: 'shuraym', name: 'سعود الشريم', folder: 'Saood_ash-Shuraym_128kbps' },
    { id: 'ghamdi', name: 'سعد الغامدي', folder: 'Ghamadi_40kbps' },
    { id: 'hudhaify', name: 'علي الحذيفي', folder: 'Hudhaify_128kbps' },
    { id: 'husary', name: 'محمود خليل الحصري', folder: 'Husary_128kbps' },
    { id: 'minshawy', name: 'محمد صديق المنشاوي (مرتل)', folder: 'Minshawy_Murattal_128kbps' },
    { id: 'minshawy-mujawwad', name: 'محمد صديق المنشاوي (مجود)', folder: 'Minshawy_Mujawwad_192kbps' },
    { id: 'tablawy', name: 'محمد الطبلاوي', folder: 'Mohammad_al_Tablaway_128kbps' },
    { id: 'ayyoub', name: 'محمد أيوب', folder: 'Muhammad_Ayyoub_128kbps' },
    { id: 'qatami', name: 'ناصر القطامي', folder: 'Nasser_Alqatami_128kbps' },
    { id: 'dussary', name: 'ياسر الدوسري', folder: 'Yasser_Ad-Dussary_128kbps' },
    { id: 'muaiqly', name: 'ماهر المعيقلي', folder: 'MaherAlMuaiqly128kbps' },
    { id: 'budair', name: 'صلاح البدير', folder: 'Salah_Al_Budair_128kbps' },
    { id: 'juhany', name: 'عبد الله عواد الجهني', folder: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps' },
    { id: 'bukhatir', name: 'صلاح بوخاطر', folder: 'Salaah_AbdulRahman_Bukhatir_128kbps' },
    { id: 'rifai', name: 'هاني الرفاعي', folder: 'Hani_Rifai_192kbps' },
    { id: 'jibreel', name: 'محمد جبريل', folder: 'Muhammad_Jibreel_128kbps' },
    { id: 'suesy', name: 'علي حجاج السويسي', folder: 'Ali_Hajjaj_AlSuesy_128kbps' },
    { id: 'alili', name: 'عزيز عليلي', folder: 'aziz_alili_128kbps' },
    { id: 'basfar', name: 'عبدالله بصفر', folder: 'Abdullah_Basfar_192kbps' },
    { id: 'matroud', name: 'عبدالله المطرود', folder: 'Abdullah_Matroud_128kbps' },
    { id: 'shaatree', name: 'أبو بكر الشاطري', folder: 'Abu_Bakr_Ash-Shaatree_128kbps' },
    { id: 'neana', name: 'أحمد نعينع', folder: 'Ahmed_Neana_128kbps' },
    { id: 'ajamy', name: 'أحمد بن علي العجمي', folder: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net' },
    { id: 'alaqimy', name: 'أكرم العلاقمي', folder: 'Akram_AlAlaqimy_128kbps' },
    { id: 'jabir', name: 'علي جابر', folder: 'Ali_Jaber_64kbps' },
    { id: 'sowaid', name: 'أيمن رشدي سويد', folder: 'Ayman_Sowaid_64kbps' },
    { id: 'abbad', name: 'فارس عباد', folder: 'Fares_Abbad_64kbps' },
    { id: 'akhdar', name: 'إبراهيم الأخضر', folder: 'Ibrahim_Akhdar_32kbps' },
    { id: 'qahtanee', name: 'خالد القحطاني', folder: 'Khaalid_Abdullaah_al-Qahtaanee_192kbps' },
    { id: 'abdulkareem', name: 'محمد عبدالكريم', folder: 'Muhammad_AbdulKareem_128kbps' },
    { id: 'qasim', name: 'عبدالمحسن القاسم', folder: 'Muhsin_Al_Qasim_192kbps' },
    { id: 'sahl', name: 'سهل ياسين', folder: 'Sahl_Yassin_128kbps' },
    { id: 'salamah', name: 'ياسر سلامة', folder: 'Yaser_Salamah_128kbps' },
    { id: 'tunaiji', name: 'خليفة الطنيجي', folder: 'khalefa_al_tunaiji_64kbps' },
    { id: 'banna', name: 'محمود علي البنا', folder: 'mahmoud_ali_al_banna_32kbps' },
    { id: 'mansoori', name: 'كريم منصوري', folder: 'Karim_Mansoori_40kbps' },
    { id: 'husary-mujawwad', name: 'محمود خليل الحصري (مجوّد)', folder: 'Husary_128kbps_Mujawwad' },
    { id: 'husary-muallim', name: 'محمود خليل الحصري (المعلّم)', folder: 'Husary_Muallim_128kbps' },
    { id: 'minshawy-teacher', name: 'محمد صديق المنشاوي (المعلّم)', folder: 'Minshawy_Teacher_128kbps' },
];

export const DEFAULT_RECITER = RECITERS[0];

export function reciterById(id: string): Reciter {
    return RECITERS.find((reciter) => reciter.id === id) ?? DEFAULT_RECITER;
}
