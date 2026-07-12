import { useEffect, useState } from 'react';
import Pet from './components/Pet';

type PetEvent = 'created' | 'deleted' | 'bulk' | null;

export default function App() {
  const [event, setEvent] = useState<PetEvent>(null);

  useEffect(() => {
    window.electronAPI.onPetEvent((e) => setEvent(e as PetEvent));
  }, []);

  return <Pet event={event} onAnimationEnd={() => setEvent(null)} />;
}