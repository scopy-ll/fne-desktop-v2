import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'

type NetworkContextType = {
    netQuality: 'none' | 'poor' | 'medium' | 'good'
    isRetrying: boolean
    retryConnection: () => Promise<void>
}

const NetworkContext = createContext<NetworkContextType>({
    netQuality: 'good',
    isRetrying: false,
    retryConnection: async () => {},
})

export function NetworkProvider({ children }: { children: React.ReactNode }): JSX.Element {
    const [netQuality, setNetQuality] = useState<'none' | 'poor' | 'medium' | 'good'>('good')
    const [isRetrying, setIsRetrying] = useState(false)

    const checkConnectivity = useCallback(async () => {
        try {
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                setNetQuality('none')
                return
            }
            const controller = new AbortController()
            const t = setTimeout(() => controller.abort(), 3000)
            const start = performance.now()
            await fetch('https://www.gstatic.com/generate_204', {
                method: 'GET',
                mode: 'no-cors',
                cache: 'no-store',
                signal: controller.signal,
            })
            clearTimeout(t)
            const ms = performance.now() - start
            if (ms < 200) setNetQuality('good')
            else if (ms < 800) setNetQuality('medium')
            else setNetQuality('poor')
        } catch {
            setNetQuality('none')
        }
    }, [])

    useEffect(() => {
        const onlineHandler = () => checkConnectivity()
        const offlineHandler = () => setNetQuality('none')
        
        window.addEventListener('online', onlineHandler)
        window.addEventListener('offline', offlineHandler)
        
        checkConnectivity()
        const id = setInterval(checkConnectivity, 10000)
        
        return () => {
            window.removeEventListener('online', onlineHandler)
            window.removeEventListener('offline', offlineHandler)
            clearInterval(id)
        }
    }, [checkConnectivity])

    const retryConnection = async () => {
        setIsRetrying(true)
        await checkConnectivity()
        setIsRetrying(false)
    }

    return (
        <NetworkContext.Provider value={{ netQuality, isRetrying, retryConnection }}>
            {children}
        </NetworkContext.Provider>
    )
}

export function useNetwork() {
    return useContext(NetworkContext)
}
