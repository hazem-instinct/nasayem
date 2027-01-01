import React from 'react';
import { reciterInitial, reciterPhoto } from '../data/reciterPhotos';

/** دايرة صورة القارئ. لو مفيش صورة، دايرة بحرف من اسمه — مش مكان فاضي. */
export default function ReciterAvatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
    const photo = reciterPhoto(id);
    /* لو الصورة مش موجودة على الجهاز (أول فتح من غير نت مثلًا) بنرجع للحرف،
       فمفيش دايرة فاضية في أي حال */
    const [failed, setFailed] = React.useState(false);
    const show = photo && !failed;
    return (
        <span
            className="deen-avatar"
            style={{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.55)) }}
            aria-hidden="true"
        >
            {show ? (
                <img src={photo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
            ) : (
                <span>{reciterInitial(name)}</span>
            )}
        </span>
    );
}
