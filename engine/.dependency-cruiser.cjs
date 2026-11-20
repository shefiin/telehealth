module.exports = {
    forbidden: [
        {
            name: 'no-circular',
            severity: 'error',
            comment: 'Circular dependencies cause memory leaks and unpredictable boot order.',
            from: {},
            to: {
                circular: true,
            },
        },

        {
            name: 'domain-must-not-depend-on-outer-layers',
            severity: 'error',
            comment: 'The domain layer represents pure business truth. It must NEVER import infrastructure or presentation.',
            from: {
                path: '^src/modules/[^/]+/domain',
            },
            to: {
                path: '^src/modules/[^/]+/(infrastructure|presentation)',
            },
        },

        {
            name: 'application-must-not-depend-on-infrastructure',
            severity: 'error',
            comment: 'Use cases must depend on domain interfaces (IUserRepository), NEVER on concrete infrastructure classes.',
            from: {
                path: '^src/modules/[^/]+/application',
            },
            to: {
                path: '^src/modules/[^/]+/infrastructure',
            },
        },

        {
            name: 'modules-must-only-import-via-public',
            severity: 'error',
            comment: 'Modules must NEVER import private internals of other modules. All cross-module communication must go through public/.',
            from: {
                path: '^src/modules/([^/]+)/',
            },
            to: {
                path: '^src/modules/([^/]+)/',
                pathNot: [
                    '^src/modules/$1/',
                    '^src/modules/[^/]+/public/',
                ],
            },
        },
    ],
    options: {
        doNotFollow: {
            path: 'node_modules',
        },
        tsPreCompilationDeps: true,
        tsConfig: {
            fileName: 'tsconfig.json',
        },
    },
};