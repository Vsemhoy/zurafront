import { boProfile, boStatusText } from '../entities/chat/bo';

export default function BoAvatar({ profile = boProfile, state = 'idle', large = false }) {
  return <span className={`bo-avatar bo-avatar--${state}${large ? ' bo-avatar--large' : ''}`} title={boStatusText[state] || profile.description || boProfile.description}>
    <span className="bo-avatar-crop"><img src={profile.avatar || boProfile.avatar} alt={profile.name || boProfile.name}/></span>
    {state !== 'idle' && <span className="bo-avatar-indicator" aria-hidden="true">{state === 'failed' ? '!' : state === 'cancelled' ? 'Ⅱ' : state === 'compacting' ? '≡' : '· · ·'}</span>}
  </span>;
}
