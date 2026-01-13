import '../styles/globals.css';
import { SonicWalletProvider } from '../context/SonicWalletContext';
import SonicAuthModal from '../components/auth/SonicAuthModal';
import ConnectionStatus from '../components/ConnectionStatus';
import ProfileCreationModal from '../components/ProfileCreationModal';

export default function MyApp({ Component, pageProps }) {
  return (
    <SonicWalletProvider>
      <Component {...pageProps} />
      <ConnectionStatus />
      <SonicAuthModal />
      <ProfileCreationModal />
    </SonicWalletProvider>
  );
}