import { useState, useCallback, useRef, useEffect } from 'react';

interface UseStableModalOptions {
  preventCloseOnNavigation?: boolean;
  closeOnEscape?: boolean;
}

export const useStableModal = (
  initialOpen = false,
  options: UseStableModalOptions = {}
) => {
  const { preventCloseOnNavigation = true, closeOnEscape = true } = options;
  const [isOpen, setIsOpen] = useState(initialOpen);
  const navigationTimeoutRef = useRef<NodeJS.Timeout>();
  const isNavigatingRef = useRef(false);

  // Simplified - removed navigation tracking that causes issues

  // Handle escape key
  useEffect(() => {
    if (!closeOnEscape || !isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isNavigatingRef.current) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeOnEscape]);

  const open = useCallback(() => {
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggle = useCallback(() => {
    setIsOpen(prev => !prev);
  }, []);

  return {
    isOpen,
    open,
    close,
    toggle,
    setIsOpen: useCallback((value: boolean) => {
      if (!isNavigatingRef.current) {
        setIsOpen(value);
      }
    }, [])
  };
};