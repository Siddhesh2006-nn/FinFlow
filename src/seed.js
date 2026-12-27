import {mkdirSync} from 'node:fs';import {openStore,seed} from './store.js';
mkdirSync('runtime',{recursive:true});const s=openStore();seed(s);console.log('Seeded',s.rows().length,'synthetic invoices');s.db.close();
