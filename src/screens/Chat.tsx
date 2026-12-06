import { useEffect, useRef, useState } from 'react';
import { api, type ChatMessage, type Pet } from '../lib/api';
import { petContext } from '../lib/care';
import { speciesLabel } from '../lib/pets';
import { useOverview } from '../state';
import { PetSprite } from '../ui/PetSprite';
import { tagStyle } from '../ui/Tag';
import { Button, useAction } from '../ui/kit';
import { Icon } from '../ui/Icon';

export function ChatScreen({ pet }: { pet: Pet }) {
  const { data } = useOverview(pet.id);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { run } = useAction();

  useEffect(() => {
    setMessages([]);
    api.chatHistory(pet.id).then(setMessages).catch(() => {});
  }, [pet.id]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, thinking]);

  const send = async (content: string) => {
    const q = content.trim();
    if (!q || thinking) return;
    const next: ChatMessage[] = [...messages, { role: 'user', content: q }];
    setMessages(next);
    setText('');
    setError(null);
    setThinking(true);
    try {
      const res = await api.chat(next.slice(-10), pet.id, data ? petContext(data) : `Nombre: ${pet.name}. Especie: ${pet.species}.`);
      setMessages(m => [...m, { role: 'assistant', content: res.text }]);
    } catch (e: any) {
      setError(e?.message || 'No hubo respuesta');
    } finally {
      setThinking(false);
    }
  };

  const clear = () => {
    if (confirm(`¿Borrar la conversación sobre ${pet.name}?`)) run(async () => { await api.clearChat(pet.id); setMessages([]); });
  };

  const noun = speciesLabel(pet.species).toLowerCase();
  const ideas = [
    `¿Cada cuánto debería bañar a ${pet.name}?`,
    `¿Qué alimentos son tóxicos para un ${noun}?`,
    `Ideas de juego y enriquecimiento para ${pet.name}`,
    `¿Qué anoto antes de ir al vet?`,
  ];

  return (
    <div className="screen chat" style={tagStyle(pet)}>
      <div className="screen-head">
        <h1>Asistente</h1>
        {messages.length > 0 && <Button variant="quiet" icon="trash" onClick={clear}>Borrar</Button>}
      </div>
      <p className="note">
        Responde dudas generales de cuidado usando los datos de {pet.name}. No es un veterinario: ante síntomas, dolor o urgencias, llama a tu clínica.
      </p>

      <div className="chat-log" ref={listRef} aria-live="polite">
        {messages.length === 0 && !thinking && (
          <div className="chat-ideas">
            <PetSprite pet={pet} size={56} idle />
            <p>Pregunta lo que quieras sobre el día a día de {pet.name}.</p>
            <div className="chat-idea-list">
              {ideas.map(i => <button key={i} type="button" className="chip" onClick={() => send(i)}>{i}</button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>
            {m.role === 'assistant' && <span className="msg-who">Fénix</span>}
            <p>{m.content}</p>
          </div>
        ))}
        {thinking && <div className="msg msg-assistant msg-wait"><span className="msg-who">Fénix</span><p><span className="dots" aria-label="Escribiendo"><i /><i /><i /></span></p></div>}
        {error && <div className="msg msg-error"><Icon name="alert" size={14} /> {error}</div>}
      </div>

      <form className="chat-bar" onSubmit={e => { e.preventDefault(); send(text); }}>
        <label className="sr" htmlFor="chat-q">Tu pregunta</label>
        <textarea
          id="chat-q"
          rows={1}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }}
          placeholder={`Pregunta sobre ${pet.name}…`}
          maxLength={1000}
        />
        <Button type="submit" variant="primary" disabled={!text.trim() || thinking}>Enviar</Button>
      </form>
    </div>
  );
}
