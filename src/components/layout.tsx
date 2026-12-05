import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

type Space = 1 | 2 | 3 | 4 | 5 | 6 | 8 | 12;
type Tag = 'div' | 'section' | 'article' | 'aside' | 'header' | 'footer' | 'main' | 'nav' | 'form' | 'label' | 'button';

const SPACE: Record<Space, string> = {
  1: 'var(--dp-space-1)',
  2: 'var(--dp-space-2)',
  3: 'var(--dp-space-3)',
  4: 'var(--dp-space-4)',
  5: 'var(--dp-space-5)',
  6: 'var(--dp-space-6)',
  8: 'var(--dp-space-8)',
  12: 'var(--dp-space-12)',
};

interface LayoutProps extends HTMLAttributes<HTMLElement> {
  as?: Tag;
  gap?: Space;
  align?: CSSProperties['alignItems'];
  justify?: CSSProperties['justifyContent'];
  children?: ReactNode;
}

function layoutStyle({ gap, align, justify, style }: LayoutProps): CSSProperties {
  return {
    ...style,
    ...(gap ? { gap: SPACE[gap] } : {}),
    ...(align ? { alignItems: align } : {}),
    ...(justify ? { justifyContent: justify } : {}),
  };
}

export function Stack({ as: Tag = 'div', gap, align, justify, style, className = '', ...rest }: LayoutProps) {
  return <Tag className={`fz-stack ${className}`.trim()} style={layoutStyle({ gap, align, justify, style })} {...rest} />;
}

export function Row({ as: Tag = 'div', gap, align, justify, style, className = '', ...rest }: LayoutProps) {
  return <Tag className={`fz-row ${className}`.trim()} style={layoutStyle({ gap, align, justify, style })} {...rest} />;
}

export function Grid({ as: Tag = 'div', gap, align, justify, style, className = '', ...rest }: LayoutProps) {
  return <Tag className={`fz-grid ${className}`.trim()} style={layoutStyle({ gap, align, justify, style })} {...rest} />;
}
