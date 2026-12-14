'use client';

import { useState } from 'react';

export function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState('loading');
    setMessage('');
    try {
      const response = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) throw new Error('Não foi possível inscrever agora.');
      setState('done');
      setEmail('');
      setMessage('Pronto. Você vai receber as próximas cartas.');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Não foi possível inscrever agora.');
    }
  }

  if (state === 'done') {
    return <p className="mx-auto mt-2 max-w-xl text-sm font-semibold" role="status">{message}</p>;
  }

  return (
    <form className="mx-auto flex max-w-xl flex-col gap-2 sm:flex-row" onSubmit={submit}>
      <label className="sr-only" htmlFor="newsletter-email">Seu e-mail</label>
      <input
        className="min-w-0 flex-1 rounded-full border border-[#542a30] bg-[#fefbf3] px-5 py-4 outline-none focus:ring-2 focus:ring-[#9f4d4d]"
        id="newsletter-email"
        onChange={(event) => setEmail(event.target.value)}
        placeholder="seu@email.com"
        required
        type="email"
        value={email}
      />
      <button
        className="rounded-full bg-[#542a30] px-7 py-4 text-xs font-extrabold text-white transition hover:bg-[#9f4d4d] disabled:opacity-60"
        disabled={state === 'loading'}
        type="submit"
      >
        {state === 'loading' ? 'Enviando…' : 'Quero receber'}
      </button>
      {state === 'error' ? <span className="sr-only" role="alert">{message}</span> : null}
    </form>
  );
}
