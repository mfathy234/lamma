//! Small secrets on disk, encrypted for the current Windows user (DPAPI).
use std::{io, path::Path};

#[cfg(windows)]
fn crypt(input: &[u8], protect: bool) -> io::Result<Vec<u8>> {
    use windows::Win32::{
        Foundation::{HLOCAL, LocalFree},
        Security::Cryptography::{
            CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
        },
    };

    let size = input.len().try_into().map_err(io::Error::other)?;
    let source = CRYPT_INTEGER_BLOB { cbData: size, pbData: input.as_ptr().cast_mut() };
    let mut out = CRYPT_INTEGER_BLOB::default();
    // SAFETY: `source` borrows `input` for the call, which only reads it. On success `out` is a
    // LocalAlloc buffer of cbData bytes, copied once and then freed.
    unsafe {
        let done = if protect {
            CryptProtectData(&source, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out)
        } else {
            CryptUnprotectData(&source, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out)
        };
        done.map_err(io::Error::other)?;
        let bytes = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(Some(HLOCAL(out.pbData.cast())));
        Ok(bytes)
    }
}

#[cfg(not(windows))]
fn crypt(_: &[u8], _: bool) -> io::Result<Vec<u8>> {
    Err(io::Error::from(io::ErrorKind::Unsupported))
}

pub fn save<T: serde::Serialize>(path: &Path, value: &T) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    // Written next to it first, so a crash never leaves half a secret behind.
    let draft = path.with_extension("new");
    std::fs::write(&draft, crypt(&serde_json::to_vec(value)?, true)?)?;
    std::fs::rename(draft, path)
}

/// `None` when nothing was saved.
pub fn load<T: serde::de::DeserializeOwned>(path: &Path) -> io::Result<Option<T>> {
    match std::fs::read(path) {
        Ok(sealed) => Ok(Some(serde_json::from_slice(&crypt(&sealed, false)?)?)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

pub fn remove(path: &Path) -> io::Result<()> {
    match std::fs::remove_file(path) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn keeps_a_secret_unreadable_and_gives_it_back() {
        let path = std::env::temp_dir().join(format!("lamma-vault-{}.bin", std::process::id()));
        save(&path, &"refresh-token").unwrap();
        assert!(!std::fs::read(&path).unwrap().windows(13).any(|part| part == b"refresh-token"));
        assert_eq!(load::<String>(&path).unwrap().as_deref(), Some("refresh-token"));
        remove(&path).unwrap();
        remove(&path).unwrap();
        assert_eq!(load::<String>(&path).unwrap(), None);
    }
}
