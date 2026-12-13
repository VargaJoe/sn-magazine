import { useMemo, useState } from 'react';
import { createRepository, defaults } from './content.mjs';
import { Reader, mount } from './reader';

function OfflineReader() {
  const [settings, change] = useState(defaults);
  const repository = useMemo(() => createRepository(settings), [settings]);
  return <Reader {...{ repository, settings, change, defaults }} />;
}

mount(<OfflineReader />);
