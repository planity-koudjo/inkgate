// RFC 5321 length limits: 64 local-part, 255 domain, 63 TLD
const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,63}$/;

export function isValidEmail(email: string): boolean {
    return EMAIL_REGEX.test(email);
}
