// Director Search Tool - Cerca automaticamente e salva i dati dei registi tramite API TMDB
class DirectorSearchTool {
    constructor() {
        this.tmdbApiKey = typeof process !== 'undefined' ? process.env?.TMDB_API_KEY : undefined; // TMDB API Key
        this.tmdbBaseUrl = 'https://api.themoviedb.org/3';
        this.directorsList = [
            'Abbas Kiarostami', 'Adam Wingard', 'Agnes Varda', 'Akira Kurosawa', 'Alain Resnais',
            'Alejandro González Iñárritu', 'Aleksei Balabanov', 'Alexander Kluge', 'Alexander Sokurov',
            'Alfonso Cuarón', 'Alfred Hitchcock', 'Andrei Tarkovsky', 'Anna Biller', 'Anna Boden',
            'Ari Aster', 'Arthur Penn', 'Barry Jenkins', 'Ben Wheatley', 'Béla Tarr', 'Billy Wilder',
            'Bi Gan', 'Bong Joon-ho', 'Brian De Palma', 'Buster Keaton', 'Carl Theodor Dreyer',
            'Cary Joji Fukunaga', 'Céline Sciamma', 'Chad Stahelski', 'Charlie Chaplin', 'Charlie Kaufman',
            'Chantal Akerman', 'Chloe Domont', 'Chloe Okuno', 'Chloé Zhao', 'Christopher Nolan',
            'Ciro Guerra', 'Claude Chabrol', 'Corneliu Porumboiu', 'Cristian Mungiu', 'Dan Trachtenberg',
            'Danny Boyle', 'Dario Argento', 'David Cronenberg', 'David Lynch', 'David Robert Mitchell',
            'Denis Villeneuve', 'Dw Griffith', 'Edgar Wright', 'Éric Rohmer', 'Emerald Fennell',
            'Erich von Stroheim', 'Fede Álvarez', 'Federico Fellini', 'Fatih Akin', 'Francis Ford Coppola',
            'François Truffaut', 'Frank Capra', 'Fritz Lang', 'Gaspar Noé', 'George A Romero',
            'George Cukor', 'George Lucas', 'Georges Méliès', 'Greta Gerwig', 'Hal Ashby',
            'Howard Hawks', 'Hou Hsiao-hsien', 'Ida Lupino', 'Ingmar Bergman', 'James Wan',
            'Jane Campion', 'Jean Renoir', 'Jean-Luc Godard', 'Jeremy Saulnier', 'Jia Zhangke',
            'Jim Jarmusch', 'Joanna Hogg', 'Joel Coen', 'John Carpenter', 'John Cassavetes',
            'John Ford', 'John Huston', 'Jordan Peele', 'Josef von Sternberg', 'Josephine Decker',
            'Julia Ducournau', 'Kathryn Bigelow', 'Ken Loach', 'Kenji Mizoguchi', 'Kelly Reichardt',
            'Kleber Mendonça Filho', 'Krzyzstof Kieslowski', 'Lars von Trier', 'Leni Riefenstahl',
            'Lisandro Alonso', 'Luchino Visconti', 'Lucrecia Martel', 'Lucile Hadžihalilović',
            'Lulu Wang', 'Lynne Ramsay', 'Marguerite Duras', 'Mario Bava', 'Mariama Diallo',
            'Martin Scorsese', 'Masaki Kobayashi', 'Matt Reeves', 'Mati Diop', 'Mélanie Laurent',
            'Michael Haneke', 'Michelangelo Antonioni', 'Mike Flanagan', 'Mike Leigh', 'Mike Nichols',
            'Nicolas Winding Refn', 'Nicholas Ray', 'Nuri Bilge Ceylan', 'Orson Welles', 'Ousmane Sembène',
            'Oz Perkins', 'Pan Nalin', 'Panos Cosmatos', 'Park Chan-wook', 'Patty Jenkins',
            'Paul Thomas Anderson', 'Pedro Costa', 'Pier Paolo Pasolini', 'Quentin Tarantino',
            'Rainer Werner Fassbinder', 'Radu Jude', 'Remi Weekes', 'Ridley Scott', 'Ruben Östlund',
            'Robert Altman', 'Robert Bresson', 'Robert Eggers', 'Roberto Rossellini', 'Rose Glass',
            'Ryan Coogler', 'Ryan Fleck', 'Ryusuke Hamaguchi', 'Sam Peckinpah', 'Satyajit Ray',
            'Safdie Brothers', 'Sean Baker', 'Sergei Eisenstein', 'Sergio Leone', 'S. Craig Zahler',
            'Sidney Lumet', 'Sofia Coppola', 'Souleymane Cissé', 'Spike Jonze', 'Stanley Kubrick',
            'Steven Spielberg', 'Taika Waititi', 'Taylor Sheridan', 'Terrence Malick', 'Thomas Vinterberg',
            'Ti West', 'Trey Edward Shults', 'Tsai Ming-liang', 'Vittorio De Sica', 'Werner Herzog',
            'Wes Anderson', 'Wim Wenders', 'William Wyler', 'Wong Kar-wai', 'Woody Allen',
            'Yasujirō Ozu', 'Yorgos Lanthimos', 'Zhang Yimou'
        ];
        
        this.results = [];
        this.failedSearches = [];
    }

    async makeRequest(url) {
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error('Request failed:', error);
            throw error;
        }
    }

    async searchPerson(query) {
        const searchUrl = `${this.tmdbBaseUrl}/search/person?api_key=${this.tmdbApiKey}&query=${encodeURIComponent(query)}&language=en-US`;
        return await this.makeRequest(searchUrl);
    }

    async getPersonDetails(personId) {
        const detailsUrl = `${this.tmdbBaseUrl}/person/${personId}?api_key=${this.tmdbApiKey}&language=en-US`;
        const creditsUrl = `${this.tmdbBaseUrl}/person/${personId}/movie_credits?api_key=${this.tmdbApiKey}&language=en-US`;
        
        const [details, credits] = await Promise.all([
            this.makeRequest(detailsUrl),
            this.makeRequest(creditsUrl)
        ]);

        // Conta solo i film diretti
        const directedMovies = credits.crew ? 
            credits.crew.filter(movie => movie.job === 'Director' && this.isValidMovie(movie)) : [];

        console.log(`Found ${directedMovies.length} directed movies for ${details.name}`);
        console.log(`Total crew items: ${credits.crew ? credits.crew.length : 0}`);
        if (credits.crew && credits.crew.length > 0) {
            console.log(`Sample crew jobs: ${credits.crew.slice(0, 5).map(m => m.job).join(', ')}`);
        }

        return {
            id: details.id,
            name: details.name,
            biography: details.biography || '',
            birthday: details.birthday,
            deathday: details.deathday,
            placeOfBirth: details.place_of_birth,
            profilePath: details.profile_path ? `https://image.tmdb.org/t/p/w500${details.profile_path}` : null,
            knownForDepartment: details.known_for_department,
            popularity: details.popularity || 0,
            directedMovies: directedMovies.map(movie => ({
                id: movie.id,
                title: movie.title,
                year: movie.release_date ? new Date(movie.release_date).getFullYear() : null,
                posterPath: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
                popularity: movie.popularity || 0
            }))
        };
    }

    isValidMovie(movie) {
        // Filtra documentari, TV shows, etc.
        return movie.job === 'Director' &&
               movie.release_date &&
               !movie.title.toLowerCase().includes('documentary') &&
               !movie.title.toLowerCase().includes('tv') &&
               !movie.title.toLowerCase().includes('show');
    }

    findBestDirectorMatch(searchResults, originalName) {
        const originalLower = originalName.toLowerCase().trim();
        let bestMatch = null;
        let bestScore = 0;

        for (const person of searchResults) {
            const personLower = person.name.toLowerCase().trim();
            let score = 0;

            // Exact match = highest score
            if (personLower === originalLower) {
                score = 100;
            }
            // Contains match = high score
            else if (personLower.includes(originalLower) || originalLower.includes(personLower)) {
                score = 80;
            }
            // Word overlap = medium score
            else {
                const originalWords = originalLower.split(' ').filter(w => w.length > 1);
                const personWords = personLower.split(' ').filter(w => w.length > 1);
                
                const overlap = originalWords.filter(w1 => 
                    personWords.some(w2 => w1 === w2 || w1.includes(w2) || w2.includes(w1))
                ).length;
                
                if (overlap > 0) {
                    score = (overlap / Math.max(originalWords.length, personWords.length)) * 60;
                }
            }

            // Bonus for directors
            if (person.known_for_department === 'Directing') {
                score += 20;
            }

            // Bonus for popularity (but not too much)
            if (person.popularity) {
                score += Math.min(person.popularity / 10, 10);
            }

            if (score > bestScore && score >= 30) { // Minimum threshold
                bestScore = score;
                bestMatch = person;
            }
        }

        return bestMatch;
    }

    async searchDirectorWithFallbacks(directorName) {
        const searchVariations = [
            directorName, // Exact name
            directorName.split(' ').slice(-1)[0], // Last name only
            directorName.split(' ').slice(0, -1).join(' '), // First name(s) only
            directorName.replace(/['']/g, ''), // Remove apostrophes
            directorName.replace(/\s+/g, '+') // Replace spaces with +
        ];

        for (const variation of searchVariations) {
            try {
                console.log(`Trying search variation: "${variation}"`);
                const searchData = await this.searchPerson(variation);
                
                if (searchData.results && searchData.results.length > 0) {
                    console.log(`Found ${searchData.results.length} results for "${variation}"`);
                    
                    // Filter results to prioritize directors
                    const directors = searchData.results.filter(person => 
                        person.known_for_department === 'Directing' || 
                        person.department === 'Directing'
                    );
                    
                    console.log(`Found ${directors.length} directors in results`);
                    
                    if (directors.length > 0) {
                        return directors;
                    }
                    
                    // If no specific directors found, return all results
                    return searchData.results;
                }
            } catch (error) {
                console.warn(`Search failed for variation "${variation}":`, error);
                continue;
            }
        }

        return [];
    }

    async searchAndSaveDirectors() {
        console.log(`Starting search for ${this.directorsList.length} directors...`);
        
        for (let i = 0; i < this.directorsList.length; i++) {
            const directorName = this.directorsList[i];
            console.log(`\n[${i + 1}/${this.directorsList.length}] Searching for: ${directorName}`);
            
            try {
                // Add delay to respect API rate limits
                if (i > 0) {
                    await new Promise(resolve => setTimeout(resolve, 250));
                }

                const searchResults = await this.searchDirectorWithFallbacks(directorName);
                
                if (searchResults && searchResults.length > 0) {
                    const bestMatch = this.findBestDirectorMatch(searchResults, directorName);
                    
                    if (bestMatch) {
                        console.log(`✅ Found: ${bestMatch.name} (ID: ${bestMatch.id})`);
                        
                        // Get detailed information
                        const details = await this.getPersonDetails(bestMatch.id);
                        
                        this.results.push({
                            searchedName: directorName,
                            matchedName: bestMatch.name,
                            matchScore: this.calculateMatchScore(bestMatch, directorName),
                            ...details
                        });
                        
                        console.log(`   Movies directed: ${details.directedMovies.length}`);
                    } else {
                        console.log(`❌ No suitable match found for: ${directorName}`);
                        this.failedSearches.push(directorName);
                    }
                } else {
                    console.log(`❌ No search results for: ${directorName}`);
                    this.failedSearches.push(directorName);
                }
            } catch (error) {
                console.error(`❌ Error searching for ${directorName}:`, error);
                this.failedSearches.push(directorName);
            }
        }

        // Save results
        await this.saveResults();
        
        // Print summary
        this.printSummary();
    }

    calculateMatchScore(match, originalName) {
        const originalLower = originalName.toLowerCase();
        const matchLower = match.name.toLowerCase();
        
        if (matchLower === originalLower) return 1.0;
        if (matchLower.includes(originalLower) || originalLower.includes(matchLower)) return 0.8;
        
        const originalWords = originalLower.split(' ').filter(w => w.length > 1);
        const matchWords = matchLower.split(' ').filter(w => w.length > 1);
        
        const overlap = originalWords.filter(w1 => 
            matchWords.some(w2 => w1 === w2 || w1.includes(w2) || w2.includes(w1))
        ).length;
        
        return overlap / Math.max(originalWords.length, matchWords.length);
    }

    async saveResults() {
        const data = {
            timestamp: new Date().toISOString(),
            totalSearched: this.directorsList.length,
            totalFound: this.results.length,
            totalFailed: this.failedSearches.length,
            directors: this.results,
            failedSearches: this.failedSearches
        };

        const jsonString = JSON.stringify(data, null, 2);
        
        // Save to file using Node.js fs module (if available)
        if (typeof require !== 'undefined') {
            const fs = require('fs');
            const path = require('path');
            const filePath = path.join(__dirname, '../../data/directors-database.json');
            fs.writeFileSync(filePath, jsonString);
            console.log(`\n📁 Results saved to: ${filePath}`);
        } else {
            // Fallback for browser environment
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `directors-database-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            console.log('\n📁 Results saved to file!');
        }
    }

    printSummary() {
        console.log('\n' + '='.repeat(50));
        console.log('SEARCH SUMMARY');
        console.log('='.repeat(50));
        console.log(`Total directors searched: ${this.directorsList.length}`);
        console.log(`Successfully found: ${this.results.length}`);
        console.log(`Failed searches: ${this.failedSearches.length}`);
        console.log(`Success rate: ${((this.results.length / this.directorsList.length) * 100).toFixed(1)}%`);
        
        if (this.failedSearches.length > 0) {
            console.log('\nFailed searches:');
            this.failedSearches.forEach(name => console.log(`  - ${name}`));
        }
        
        console.log('\nTop matches by popularity:');
        const sortedResults = [...this.results].sort((a, b) => b.popularity - a.popularity);
        sortedResults.slice(0, 10).forEach((director, index) => {
            console.log(`  ${index + 1}. ${director.name} (${director.directedMovies.length} movies, popularity: ${director.popularity.toFixed(1)})`);
        });
    }
}

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = DirectorSearchTool;
}

// Auto-execute the search if this script is run directly
if (typeof require !== 'undefined' && require.main === module) {
    const searchTool = new DirectorSearchTool();
    
    // Set API key from environment variable or command line argument
    const apiKey = process.env.TMDB_API_KEY || process.argv[2];
    if (!apiKey) {
        console.error('❌ TMDB API key required!');
        console.error('Set TMDB_API_KEY environment variable or pass as command line argument');
        process.exit(1);
    }
    
    searchTool.tmdbApiKey = apiKey;
    searchTool.searchAndSaveDirectors().catch(console.error);
} else if (typeof window !== 'undefined') {
    // Browser environment - export for use in other files
    window.DirectorSearchTool = DirectorSearchTool;
} 