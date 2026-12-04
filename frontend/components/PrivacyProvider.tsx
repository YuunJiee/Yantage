'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { PREF_COOKIES, writeCookie } from '@/lib/prefs';

interface PrivacyContextType {
    isPrivacyMode: boolean;
    togglePrivacyMode: () => void;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

/** `initialPrivacy` comes from the cookie on the server, so masked numbers are masked in the first HTML too. */
export function PrivacyProvider({ children, initialPrivacy }: { children: React.ReactNode; initialPrivacy?: boolean }) {
    const [isPrivacyMode, setIsPrivacyMode] = useState(initialPrivacy ?? false);

    // One-time migration of the setting saved before prefs moved to cookies.
    useEffect(() => {
        const legacy = localStorage.getItem('privacy-mode');
        localStorage.removeItem('privacy-mode');
        if (initialPrivacy !== undefined || legacy === null) return;
        writeCookie(PREF_COOKIES.privacy, legacy);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time migration from localStorage, which only exists after hydration
        if (legacy === 'true') setIsPrivacyMode(true);
    }, [initialPrivacy]);

    const togglePrivacyMode = () => {
        setIsPrivacyMode(prev => {
            const newValue = !prev;
            writeCookie(PREF_COOKIES.privacy, String(newValue));
            return newValue;
        });
    };

    return (
        <PrivacyContext.Provider value={{ isPrivacyMode, togglePrivacyMode }}>
            {children}
        </PrivacyContext.Provider>
    );
}

export function usePrivacy() {
    const context = useContext(PrivacyContext);
    if (context === undefined) {
        throw new Error('usePrivacy must be used within a PrivacyProvider');
    }
    return context;
}
