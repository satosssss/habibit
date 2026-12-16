import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';

/**
 * Accounts spec R1, as amended by optional sign-in spec O1: signing in is a
 * choice, not a gate. There is no middleware and no `authorized` callback, so
 * nothing redirects an anonymous visitor to /login.
 *
 * The session deliberately carries three profile fields and
 * nothing else: name, email and avatar. Google returns far more (locale, sub,
 * hd, email_verified) and none of it is needed on the client.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  callbacks: {
    jwt({ token, profile }) {
      if (profile) {
        token.name = profile.name ?? null;
        token.email = profile.email ?? null;
        token.picture = typeof profile.picture === 'string' ? profile.picture : null;
      }
      return token;
    },
    session({ session, token }) {
      session.user.name = typeof token.name === 'string' ? token.name : '';
      session.user.email = typeof token.email === 'string' ? token.email : '';
      session.user.image = typeof token.picture === 'string' ? token.picture : '';
      return session;
    },
  },
});
