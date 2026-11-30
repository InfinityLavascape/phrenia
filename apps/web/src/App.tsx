import AuthScreen from "./AuthScreen";
import Shell from "./Shell";
import { useMe } from "./queries";

export default function App() {
  const me = useMe();
  if (me.isPending) return <p role="status" className="page dim">loading...</p>;
  if (me.isError) return <p role="alert" className="page err">Cannot reach the server. Is the API running on port 8787?</p>;
  return me.data ? <Shell me={me.data} /> : <AuthScreen />;
}
