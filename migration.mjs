import fs from 'node:fs/promises';
import path from 'node:path';

// These are the actual on-disk names used by the two earlier Windows apps.
// Never overwrite the user's new choices, or revive deleted settings on a later launch.
export async function importPreviousData(base){
  const dest=path.join(base,'StarMates'),marker=path.join(dest,'data','.imported');
  await fs.mkdir(path.dirname(marker),{recursive:true});
  if(await fs.stat(marker).catch(()=>null))return;
  for(const old of ['DeskMates','TokenScope']){
    for(const file of ['data/billing.json','data/official-prices.json','data/activity-stats.json','data/deskmates.json','position.txt']){
      try{
        await fs.copyFile(path.join(base,old,file),path.join(dest,file.replace('deskmates.json','starmates.json')),fs.constants.COPYFILE_EXCL);
      }catch(e){if(!['EEXIST','ENOENT'].includes(e.code))throw e;}
    }
  }
  const packs=path.join(base,'DeskMates','characters');
  if((await fs.lstat(packs).catch(()=>null))?.isDirectory()){
    await fs.cp(packs,path.join(dest,'characters'),{recursive:true,force:false,filter:async p=>!(await fs.lstat(p)).isSymbolicLink()});
  }
  await fs.writeFile(marker,'2.0.0');
}
