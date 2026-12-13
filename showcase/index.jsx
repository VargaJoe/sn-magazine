import { Repository } from '@sensenet/client-core';
import { Reader, mount } from './reader';

// Public, anonymous reads. A connection error belongs to the engine's error UI.
const repository = new Repository({ repositoryUrl: process.env.REACT_APP_API_URL });
mount(<Reader repository={repository} />);
