import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../state';
import { PetSprite } from '../ui/PetSprite';
import { Tag } from '../ui/Tag';
import { Button, Field, Segmented } from '../ui/kit';
import { Icon } from '../ui/Icon';

// Mascotas de muestra para la portada (no son datos de nadie).
const DEMO = [
  { id: 'd1', name: 'Luna', species: 'cat', coat: 'cat-0', tag_color: 'cobalt', room_slot: 0 },
  { id: 'd2', name: 'Toby', species: 'dog', coat: 'dog-3', tag_color: 'red', room_slot: 1 },
  { id: 'd3', name: 'Kiwi', species: 'bird', coat: 'bird-0', tag_color: 'gold', room_slot: 2 },
  { id: 'd4', name: 'Copo', species: 'rabbit', coat: 'rabbit-2', tag_color: 'lime', room_slot: 3 },
] as any[];

const POINTS: [string, string][] = [
  ['today', 'Rutina diaria con racha: comida, agua, paseo, medicinas'],
  ['syringe', 'Carnet de vacunas y desparasitación con avisos de vencimiento'],
  ['scale', 'Peso, medicamentos y alimentación en un solo historial'],
  ['doc', 'Recetas, análisis e informes del vet guardados por mascota'],
  ['flip', 'Ficha lista para imprimir o enseñar en la consulta'],
];

export function AuthScreen() {
  const { signIn } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState<{ id: string; question: string } | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadCaptcha = async () => {
    setCaptcha(null);
    setAnswer('');
    try { setCaptcha(await api.captcha()); } catch { setError('No se pudo cargar la verificación'); }
  };

  useEffect(() => { if (mode === 'register') loadCaptcha(); setError(''); }, [mode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = mode === 'login'
        ? await api.login(email, password)
        : await api.register({ email, password, name: name.trim(), captchaId: captcha?.id || '', captchaAnswer: answer.trim() });
      signIn(res.user, res.sessionId);
    } catch (err: any) {
      setError(err.message || 'No se pudo entrar');
      if (mode === 'register') loadCaptcha();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth-hero">
        <span className="wordmark">FÉNIX</span>
        <div className="auth-ring" aria-hidden>
          <span className="auth-ring-wire" />
          {DEMO.map((p, i) => (
            <span key={p.id} className="auth-hang" style={{ animationDelay: `${i * 0.35}s` }}>
              <Tag pet={p} />
              <PetSprite pet={p} size={56} idle />
            </span>
          ))}
        </div>
        <h1>La libreta de cuidado de tus mascotas.</h1>
        <ul className="auth-points">
          {POINTS.map(([icon, text]) => <li key={text}><Icon name={icon} size={16} />{text}</li>)}
        </ul>
      </section>

      <section className="auth-panel">
        <form className="auth-form" onSubmit={submit}>
          <Segmented<'login' | 'register'>
            label="Acceso"
            value={mode}
            onChange={setMode}
            options={[{ id: 'login', label: 'Entrar' }, { id: 'register', label: 'Crear cuenta' }]}
          />
          {mode === 'register' && (
            <Field label="Tu nombre">
              <input value={name} onChange={e => setName(e.target.value)} required autoComplete="name" maxLength={60} />
            </Field>
          )}
          <Field label="Correo">
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
          <Field label="Contraseña" hint={mode === 'register' ? 'Mínimo 6 caracteres' : undefined}>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </Field>
          {mode === 'register' && (
            <Field label={captcha ? `Verificación: ¿cuánto es ${captcha.question}?` : 'Verificación: cargando…'}>
              <div className="row-tight">
                <input inputMode="numeric" value={answer} onChange={e => setAnswer(e.target.value)} required disabled={!captcha} autoComplete="off" className="captcha-input" />
                <button type="button" className="link-btn" onClick={loadCaptcha}>Otra</button>
              </div>
            </Field>
          )}
          {error && <p className="form-error" role="alert"><Icon name="alert" size={14} /> {error}</p>}
          <Button type="submit" variant="primary" busy={busy} className="full">
            {mode === 'login' ? 'Entrar' : 'Crear cuenta'}
          </Button>
          <p className="muted small center">Fénix organiza el cuidado; no sustituye la atención veterinaria.</p>
        </form>
      </section>
    </div>
  );
}
