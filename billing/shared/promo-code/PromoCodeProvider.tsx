import React, { createContext, useContext } from "react";

import {
  type TPromoCode,
  type UsePromoCodeDeps,
  usePromoCode,
} from "./usePromoCode";

const PromoCodeContext = createContext<TPromoCode | null>(null);

export const usePromoCodeValue = () => {
  const context = useContext(PromoCodeContext);
  if (!context) {
    throw new Error(
      "usePromoCodeValue must be used within a PromoCodeProvider",
    );
  }
  return context;
};

export const PromoCodeProvider = ({
  children,
  ...deps
}: UsePromoCodeDeps & { children: React.ReactNode }) => {
  const promoCode = usePromoCode(deps);

  return (
    <PromoCodeContext.Provider value={promoCode}>
      {children}
    </PromoCodeContext.Provider>
  );
};
