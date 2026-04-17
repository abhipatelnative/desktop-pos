import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Hook to handle global keyboard shortcuts for the application.
 * - Ctrl + T: Navigate to Table View
 * - Ctrl + I: Navigate to Reports
 * - Ctrl + R: Navigate to Reports (alternative)
 * - Ctrl + O: Navigate to POS Orders
 * - Ctrl + K: Navigate to KOTs
 */
export const useKeyboardShortcuts = () => {
    const navigate = useNavigate();

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            // Only handle shortcuts if Ctrl key is pressed
            if (!event.ctrlKey) return;

            const key = event.key.toLowerCase();

            switch (key) {
                case 't':
                    event.preventDefault();
                    navigate('/pos/tables/view');
                    break;
                case 'i':
                case 'r':
                    event.preventDefault();
                    navigate('/pos/reports');
                    break;
                case 'o':
                    event.preventDefault();
                    navigate('/pos/orders');
                    break;
                case 'k':
                    event.preventDefault();
                    navigate('/pos/kots');
                    break;
                default:
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [navigate]);
};
