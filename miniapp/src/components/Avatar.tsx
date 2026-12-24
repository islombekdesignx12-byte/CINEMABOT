import { useState } from 'react';
import { useApp } from '../hooks/useApp';
import { initials } from '../lib/format';
import { tgUser } from '../lib/tg';

export function Avatar({ size = 40 }: { size?: number }) {
  const { me } = useApp();
  const [bad, setBad] = useState(false);
  const url = me?.photo_url || tgUser()?.photo_url;
  const name = me?.full_name || me?.first_name || tgUser()?.first_name || 'IS';
  return (
    <span className="relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 font-semibold text-silver" style={{ width: size, height: size, fontSize: size * 0.36, boxShadow: '0 0 0 1.5px rgb(0 183 255 / .55), 0 0 16px rgb(0 183 255 / .25)' }}>
      {url && !bad ? <img src={url} alt="" className="h-full w-full object-cover" onError={() => setBad(true)} referrerPolicy="no-referrer" /> : initials(name)}
    </span>
  );
}
