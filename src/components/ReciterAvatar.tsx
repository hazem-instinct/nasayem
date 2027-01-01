import React from 'react';
import { reciterInitial, reciterPhoto } from '../data/reciterPhotos';

/** دايرة صورة القارئ. لو مفيش صورة، دايرة بحرف من اسمه — مش مكان فاضي. */
export default function ReciterAvatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
    const photo = reciterPhoto(id);
    return (
        <span
            className="deen-avatar"
            style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.42)) }}
            aria-hidden="true"
        >
            {photo ? <img src={photo} alt="" loading="lazy" decoding="async" /> : <span>{reciterInitial(name)}</span>}
        </span>
    );
}
