import { createContext, useContext, useState, useCallback, ReactNode } from "react";

interface MobileHeaderActionContextValue {
  action: ReactNode;
  setAction: (node: ReactNode) => void;
  clearAction: () => void;
}

const MobileHeaderActionContext = createContext<MobileHeaderActionContextValue>({
  action: null,
  setAction: () => {},
  clearAction: () => {},
});

export function MobileHeaderActionProvider({ children }: { children: ReactNode }) {
  const [action, setActionNode] = useState<ReactNode>(null);

  const setAction = useCallback((node: ReactNode) => setActionNode(node), []);
  const clearAction = useCallback(() => setActionNode(null), []);

  return (
    <MobileHeaderActionContext.Provider value={{ action, setAction, clearAction }}>
      {children}
    </MobileHeaderActionContext.Provider>
  );
}

export function useMobileHeaderAction() {
  return useContext(MobileHeaderActionContext);
}
