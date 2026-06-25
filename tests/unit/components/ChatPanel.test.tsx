import { describe, it, expect, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ChatPanel from '../../../src/components/ChatPanel';

describe('ChatPanel Component', () => {
  it('should render without crashing', () => {
    render(<ChatPanel />);
    expect(screen.getByTestId('chat-panel')).toBeDefined();
  });
});
