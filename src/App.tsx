import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { OfficeScene } from './finz/OfficeScene';
import FinzApp from './finz/FinzApp';
import './styles.css';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<OfficeScene />} />
        <Route path="/finz" element={<FinzApp />} />
        <Route path="*" element={<OfficeScene />} />
      </Routes>
    </BrowserRouter>
  );
}