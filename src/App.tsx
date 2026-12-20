import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { AppProvider, useApp } from './lib/session'
import { isConfigured } from './lib/supabase'
import RecipeList from './pages/RecipeList'
import RecipeView from './pages/RecipeView'
import RecipeEdit from './pages/RecipeEdit'
import Groups from './pages/Groups'
import Settings from './pages/Settings'
import Import from './pages/Import'
import ShoppingList from './pages/ShoppingList'
import Dinner from './pages/Dinner'

function TabBar() {
  return (
    <nav className="tabbar">
      <NavLink to="/" end>
        <span aria-hidden>📖</span>Recipes
      </NavLink>
      <NavLink to="/add">
        <span aria-hidden>➕</span>Add
      </NavLink>
      <NavLink to="/dinner">
        <span aria-hidden>🎲</span>Dinner
      </NavLink>
      <NavLink to="/groups">
        <span aria-hidden>🗂️</span>Groups
      </NavLink>
      <NavLink to="/settings">
        <span aria-hidden>⚙️</span>Home
      </NavLink>
    </nav>
  )
}

function Shell() {
  const { household, loading, startError, retry } = useApp()
  if (!isConfigured) {
    return (
      <main className="page center">
        <h1>Almost there</h1>
        <p className="muted">
          Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to connect the app to its database.
        </p>
      </main>
    )
  }
  if (startError) {
    return (
      <main className="page center">
        <h1>Something's not right</h1>
        <p className="notice error">{startError}</p>
        <button className="btn primary" onClick={retry}>Retry</button>
      </main>
    )
  }
  if (loading || !household) return <main className="page center"><div className="spinner" aria-label="Loading" /></main>
  return (
    <>
      <Routes>
        <Route path="/" element={<RecipeList />} />
        <Route path="/add" element={<Import />} />
        <Route path="/new" element={<RecipeEdit />} />
        <Route path="/recipe/:id" element={<RecipeView />} />
        <Route path="/recipe/:id/edit" element={<RecipeEdit />} />
        <Route path="/recipe/:id/shopping" element={<ShoppingList />} />
        <Route path="/dinner" element={<Dinner />} />
        <Route path="/groups" element={<Groups />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <TabBar />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Shell />
      </AppProvider>
    </BrowserRouter>
  )
}
