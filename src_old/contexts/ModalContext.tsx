import React, { createContext, useContext, useState, ReactNode } from 'react';

interface ModalContextType {
  openModals: Set<string>;
  openModal: (id: string) => void;
  closeModal: (id: string) => void;
  isModalOpen: (id: string) => boolean;
  closeAllModals: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
};

interface ModalProviderProps {
  children: ReactNode;
}

export const ModalProvider: React.FC<ModalProviderProps> = ({ children }) => {
  const [openModals, setOpenModals] = useState<Set<string>>(new Set());

  const openModal = (id: string) => {
    setOpenModals(prev => new Set(prev).add(id));
  };

  const closeModal = (id: string) => {
    setOpenModals(prev => {
      const newSet = new Set(prev);
      newSet.delete(id);
      return newSet;
    });
  };

  const isModalOpen = (id: string) => {
    return openModals.has(id);
  };

  const closeAllModals = () => {
    setOpenModals(new Set());
  };

  return (
    <ModalContext.Provider value={{
      openModals,
      openModal,
      closeModal,
      isModalOpen,
      closeAllModals
    }}>
      {children}
    </ModalContext.Provider>
  );
};