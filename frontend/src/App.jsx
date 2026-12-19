import PreviewLogin from './preview/PreviewLogin.jsx';
import TrackerShell from './shell/TrackerShell.jsx';

export default function App() {
  return (
    <TrackerShell
      footer={(
        <>
          <span>Currency follows your tracker settings.</span>
          <PreviewLogin />
        </>
      )}
    />
  );
}
