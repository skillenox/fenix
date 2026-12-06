import { createElement, useState, type ReactNode } from 'react';
import { go, type Route } from '../route';
import { useApp } from '../state';
import { Icon } from '../ui/Icon';
import { Tag } from '../ui/Tag';
import { Button, Sheet } from '../ui/kit';
import { PetEditor } from './PetEditor';
import { useTheme } from '../theme';

const NAV: { id: Route; label: string; short: string; icon: string }[] = [
  { id: 'hoy', label: 'Hoy', short: 'Hoy', icon: 'today' },
  { id: 'salud', label: 'Salud', short: 'Salud', icon: 'heart' },
  { id: 'docs', label: 'Documentos', short: 'Docs', icon: 'doc' },
  { id: 'ia', label: 'Asistente', short: 'IA', icon: 'chat' },
];

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { pets, activePet, setActive, user, signOut } = useApp();
  const { theme, toggle } = useTheme();
  const [adding, setAdding] = useState(false);
  const [account, setAccount] = useState(false);

  return (
    <div className="app">
      <header className="topbar">
        <a className="wordmark" href="#/hoy" aria-label="Fénix, inicio">FÉNIX</a>
        <nav className="keyring" aria-label="Tus mascotas">
          <span className="keyring-ring" aria-hidden><Icon name="ring" size={18} /></span>
          <div className="keyring-tags">
            {pets.map(p => (
              <button
                key={p.id}
                type="button"
                className={`keyring-item${p.id === activePet?.id ? ' is-active' : ''}`}
                aria-pressed={p.id === activePet?.id}
                onClick={() => setActive(p.id)}
              >
                <Tag pet={p} />
              </button>
            ))}
            <button type="button" className="keyring-add" onClick={() => setAdding(true)} aria-label="Añadir mascota" title="Añadir mascota">
              <Icon name="plus" size={14} />
            </button>
          </div>
        </nav>
        <div className="topbar-tools">
          {/* selector de apps de pako.lol (pako.lol/pako-apps.js) */}
          {createElement('pako-apps', { app: 'fenix' })}
          <button type="button" className="icon-btn on-dark" onClick={toggle} aria-label={theme === 'dark' ? 'Modo día' : 'Modo noche'} title={theme === 'dark' ? 'Modo día' : 'Modo noche'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
          <button type="button" className="icon-btn on-dark" onClick={() => setAccount(true)} aria-label="Cuenta" title="Cuenta">
            <Icon name="menu" size={16} />
          </button>
        </div>
      </header>

      <nav className="tabbar" aria-label="Secciones">
        {NAV.map(n => (
          <a key={n.id} href={`#/${n.id}`} className={`tab${route === n.id ? ' is-on' : ''}`} aria-current={route === n.id ? 'page' : undefined}>
            <Icon name={n.icon} size={18} />
            <span className="lbl-long">{n.label}</span>
            <span className="lbl-short">{n.short}</span>
          </a>
        ))}
        <a href="#/ficha" className={`tab tab-card${route === 'ficha' ? ' is-on' : ''}`} aria-current={route === 'ficha' ? 'page' : undefined}>
          <Icon name="flip" size={18} />
          <span className="lbl-long">Ficha vet</span>
          <span className="lbl-short">Ficha</span>
        </a>
      </nav>

      <main className="main" id="main">{children}</main>

      <PetEditor open={adding} onClose={() => setAdding(false)} onSaved={p => { setActive(p.id); setAdding(false); go('hoy'); }} />

      <Sheet title="Tu cuenta" open={account} onClose={() => setAccount(false)}>
        <div className="account">
          <p className="account-name">{user?.name}</p>
          <p className="muted">{user?.email}</p>
          <p className="muted small">
            Fénix organiza el cuidado de tus mascotas. No sustituye la atención de un veterinario.
          </p>
          <Button icon="door" variant="danger" onClick={() => { setAccount(false); signOut(); }}>Cerrar sesión</Button>
        </div>
      </Sheet>
    </div>
  );
}
