import { AppProvider, useApp } from './state';
import { ToastProvider } from './ui/kit';
import { Shell } from './screens/Shell';
import { AuthScreen } from './screens/Auth';
import { TodayScreen } from './screens/Today';
import { HealthScreen } from './screens/Health';
import { DocsScreen } from './screens/Docs';
import { ChatScreen } from './screens/Chat';
import { CardScreen } from './screens/Card';
import { Welcome } from './screens/Welcome';
import { PetSprite } from './ui/PetSprite';
import { useRoute } from './route';
import { ThemeProvider } from './theme';

function Boot() {
  return (
    <div className="boot" aria-busy="true">
      <PetSprite pet={{ species: 'cat', coat: 'cat-0' }} size={64} idle />
      <p>Cargando Fénix…</p>
    </div>
  );
}

function Main() {
  const { user, booting, pets, activePet } = useApp();
  const route = useRoute();
  if (booting) return <Boot />;
  if (!user) return <AuthScreen />;
  if (!pets.length || !activePet) return <Welcome />;
  return (
    <Shell route={route}>
      {route === 'hoy' && <TodayScreen pet={activePet} />}
      {route === 'salud' && <HealthScreen pet={activePet} />}
      {route === 'docs' && <DocsScreen pet={activePet} />}
      {route === 'ia' && <ChatScreen pet={activePet} />}
      {route === 'ficha' && <CardScreen pet={activePet} />}
    </Shell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppProvider>
          <Main />
        </AppProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
