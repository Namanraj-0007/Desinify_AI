import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const ACTIVE_TAB_TITLE = 'Desinify AI — Beyond the Canvas'
const INACTIVE_TAB_TITLE = 'Your masterpiece awaits ✦'

export function useTabExperience() {
  const location = useLocation()

  useEffect(() => {
    document.title = ACTIVE_TAB_TITLE

    const handleVisibilityChange = () => {
      if (document.hidden) {
        document.title = INACTIVE_TAB_TITLE
      } else {
        document.title = ACTIVE_TAB_TITLE
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [location.pathname])
}

